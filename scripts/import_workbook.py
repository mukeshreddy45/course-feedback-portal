"""
import_workbook.py - load the Excel workbook into Supabase and clean the feedback.

Steps
  1. Read the 4 tabs of the workbook.
  2. Build the reference data: batches, learners, trainers, modules, batch_modules
     and the module alias table (the documented spelling fixes).
  3. Clean and validate every feedback row; collect EVERY reason a row fails.
  4. Remove duplicates: per learner + module keep the latest valid response.
  5. Write to Supabase (via its API): reference tables, all raw rows, rejected rows,
     clean rows, and one data_quality_log entry.
  6. Verify: re-count in the database and stop with an error if anything is off.

Safe to re-run: it replaces only the historical rows. Portal submissions are never touched.

Usage (from the project folder, in the 'echo' conda environment):
  python scripts/import_workbook.py --dry-run   # clean only, write CSVs to data/output, no database
  python scripts/import_workbook.py             # clean and write to Supabase
"""
from __future__ import annotations

import argparse
import os
import sys
from collections import Counter
from datetime import datetime
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cleaning_rules import (  # noqa: E402
    DATE_FORMATS,
    RATING_COLUMNS,
    check_rating,
    clean_comment,
    fix_module_name,
    is_blank,
    is_valid_email_format,
    module_key,
    normalise_email,
    parse_timestamp,
    raw_text,
)

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_WORKBOOK = ROOT / "data" / "Course_Feedback_Sample_Data.xlsx"
OUTPUT_DIR = ROOT / "data" / "output"
REQUIRED_TABS = ["Learners", "Batches", "Batch_Modules", "Feedback_Responses"]
RAW_COLUMNS = {
    "timestamp_raw": "Timestamp",
    "email_raw": "Email",
    "module_raw": "Module",
    "teaching_raw": "Teaching (1-5)",
    "content_raw": "Content (1-5)",
    "pace_raw": "Pace (1-5)",
    "overall_raw": "Overall (1-5)",
    "liked_raw": "What did you like?",
    "improve_raw": "What can be improved?",
}

try:  # Windows terminals: make sure symbols print correctly
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass


def step(n: int, text: str) -> None:
    print(f"\n[{n}] {text}")


def info(text: str) -> None:
    print(f"    {text}")


class ImportError_(Exception):
    """Stops the import with a clear message."""


# ---------------------------------------------------------------------------
# 1. Read
# ---------------------------------------------------------------------------
def read_workbook(path: Path) -> dict[str, pd.DataFrame]:
    if not path.exists():
        raise ImportError_(f"Workbook not found: {path}")
    sheets = pd.read_excel(path, sheet_name=None, dtype=str)
    missing = [t for t in REQUIRED_TABS if t not in sheets]
    if missing:
        raise ImportError_(f"Workbook is missing tabs: {missing}")
    for tab in REQUIRED_TABS:
        info(f"{tab:<20} {len(sheets[tab]):>4} rows  · columns: {', '.join(sheets[tab].columns)}")
    return sheets


# ---------------------------------------------------------------------------
# 2. Reference data
# ---------------------------------------------------------------------------
def build_reference(sheets: dict[str, pd.DataFrame]) -> dict:
    L, B, BM = sheets["Learners"], sheets["Batches"], sheets["Batch_Modules"]

    batches = []
    for _, r in B.iterrows():
        start = datetime.strptime(str(r["Start Date"]).strip(), "%d/%m/%Y").date()
        batches.append({"batch_code": r["Batch Code"].strip(), "course": r["Course"].strip(),
                        "start_date": start.isoformat()})
    batch_codes = {b["batch_code"] for b in batches}

    trainers = sorted({str(t).strip() for t in BM["Trainer"]})
    modules = sorted({str(m).strip() for m in BM["Module"]})

    aliases = {}
    for m in modules:
        key = module_key(m)
        if key in aliases and aliases[key] != m:
            raise ImportError_(f"Two modules share the alias key '{key}': {aliases[key]} / {m}")
        aliases[key] = m

    batch_modules = []
    for _, r in BM.iterrows():
        bc = r["Batch Code"].strip()
        if bc not in batch_codes:
            raise ImportError_(f"Batch_Modules uses unknown batch {bc}")
        batch_modules.append({"batch_code": bc, "module": r["Module"].strip(), "trainer": r["Trainer"].strip()})
    pairs = Counter((b["batch_code"], b["module"]) for b in batch_modules)
    if any(n > 1 for n in pairs.values()):
        raise ImportError_("Batch_Modules lists the same module twice for one batch")

    learners, seen = [], set()
    for _, r in L.iterrows():
        email = normalise_email(r["Email"])
        if not email or not is_valid_email_format(email):
            raise ImportError_(f"Learner {r['Learner ID']} has an invalid email: {r['Email']!r}")
        if email in seen:
            raise ImportError_(f"Two learners share the email {email}")
        if r["Batch Code"].strip() not in batch_codes:
            raise ImportError_(f"Learner {r['Learner ID']} is in unknown batch {r['Batch Code']}")
        seen.add(email)
        learners.append({"learner_id": r["Learner ID"].strip(), "name": r["Learner Name"].strip(),
                         "email": email, "phone": str(r["Phone"]).strip(),
                         "batch_code": r["Batch Code"].strip()})

    info(f"{len(batches)} batches · {len(learners)} learners · {len(trainers)} trainers · "
         f"{len(modules)} modules · {len(batch_modules)} batch-module assignments")
    return {"batches": batches, "learners": learners, "trainers": trainers, "modules": modules,
            "aliases": aliases, "batch_modules": batch_modules}


# ---------------------------------------------------------------------------
# 3 + 4. Clean, validate, deduplicate
# ---------------------------------------------------------------------------
def clean_feedback(F: pd.DataFrame, ref: dict) -> dict:
    learner_by_email = {l["email"]: l for l in ref["learners"]}
    modules_of_batch: dict[str, set[str]] = {}
    for bm in ref["batch_modules"]:
        modules_of_batch.setdefault(bm["batch_code"], set()).add(bm["module"])

    stats = Counter()
    module_variants: dict[str, set[str]] = {}
    records = []

    for i, r in F.iterrows():
        raw_id = int(i) + 2  # Excel row number (row 1 is the header)
        raw = {col: raw_text(r[src]) for col, src in RAW_COLUMNS.items()}
        reasons: list[str] = []

        # Email: fix capitals/spaces, then check it is real and registered
        email = normalise_email(r["Email"])
        learner = None
        if email is None:
            reasons.append("Missing email")
        else:
            if email != str(r["Email"]):
                stats["emails_fixed"] += 1
            if not is_valid_email_format(email):
                reasons.append(f"Invalid email format ({raw['email_raw']})")
            elif email not in learner_by_email:
                reasons.append(f"Unregistered email ({email})")
            else:
                learner = learner_by_email[email]

        # Module: fix spelling via the alias table, then check it belongs to the learner's batch
        module = fix_module_name(r["Module"], ref["aliases"])
        if is_blank(r["Module"]):
            reasons.append("Missing module")
        elif module is None:
            reasons.append(f"Unknown module ({raw['module_raw']})")
        else:
            if module != str(r["Module"]):
                stats["modules_fixed"] += 1
                module_variants.setdefault(module, set()).add(str(r["Module"]))
            if learner and module not in modules_of_batch[learner["batch_code"]]:
                reasons.append(f"Module not in the learner's batch ({module} is not taught in {learner['batch_code']})")

        # Ratings: whole numbers 1-5, all four required
        ratings = {}
        for field, column in RATING_COLUMNS.items():
            value, problem = check_rating(r[column], column.split(" ")[0])
            ratings[field] = value
            if problem:
                reasons.append(problem)

        # Date: any of the known formats, stored as IST
        ts = parse_timestamp(r["Timestamp"])
        if ts is None:
            reasons.append(f"Unreadable date ({raw['timestamp_raw']})")
        elif not str(r["Timestamp"]).strip().count("/"):
            stats["dates_converted"] += 1

        records.append({
            "raw_id": raw_id, "raw": raw, "reasons": reasons,
            "learner": learner, "module": module, "ts": ts, "ratings": ratings,
            "liked": clean_comment(r["What did you like?"]),
            "improve": clean_comment(r["What can be improved?"]),
        })

    valid = [rec for rec in records if not rec["reasons"]]
    rejected = [rec for rec in records if rec["reasons"]]

    # Duplicates among VALID rows: keep the latest by submission time
    # (ties, i.e. exact copies, keep the later row in the sheet).
    latest: dict[tuple, dict] = {}
    for rec in sorted(valid, key=lambda x: (x["ts"], x["raw_id"])):
        latest[(rec["learner"]["learner_id"], rec["module"])] = rec
    kept_ids = {rec["raw_id"] for rec in latest.values()}
    clean, duplicates = [], []
    for rec in valid:
        if rec["raw_id"] in kept_ids:
            clean.append(rec)
        else:
            keeper = latest[(rec["learner"]["learner_id"], rec["module"])]
            same = rec["ts"] == keeper["ts"] and rec["ratings"] == keeper["ratings"]
            rec["dup_reason"] = (f"Exact duplicate of row {keeper['raw_id']}" if same
                                 else f"Older response; newer one kept (row {keeper['raw_id']})")
            duplicates.append(rec)

    stats.update({"raw_rows": len(records), "accepted": len(clean),
                  "rejected": len(rejected), "duplicates": len(duplicates)})
    for rec in rejected:
        for reason in rec["reasons"]:
            stats["reason: " + reason.split(" (")[0]] += 1
    return {"records": records, "clean": clean, "rejected": rejected, "duplicates": duplicates,
            "stats": stats, "module_variants": module_variants}


def print_summary(result: dict) -> None:
    s = result["stats"]
    info(f"{s['raw_rows']} rows read")
    info(f"fixed: {s['emails_fixed']} emails · {s['modules_fixed']} module names · "
         f"{s['dates_converted']} dates in other formats")
    info(f"rejected: {s['rejected']} rows")
    for key, n in sorted(((k, v) for k, v in s.items() if k.startswith("reason: ")), key=lambda kv: -kv[1]):
        info(f"   - {key[8:]}: {n}")
    info(f"duplicates removed: {s['duplicates']} (older copies)")
    info(f"clean: {s['accepted']} rows")
    total = s["accepted"] + s["rejected"] + s["duplicates"]
    mark = "OK" if total == s["raw_rows"] else "MISMATCH"
    info(f"check: {s['raw_rows']} = {s['accepted']} + {s['rejected']} + {s['duplicates']}  [{mark}]")
    if total != s["raw_rows"]:
        raise ImportError_("Row counts do not add up - nothing was written.")


def write_csvs(result: dict) -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    def frame(recs, extra):
        rows = []
        for rec in recs:
            row = {"excel_row": rec["raw_id"], **rec["raw"], **extra(rec)}
            rows.append(row)
        return pd.DataFrame(rows)

    frame(result["clean"], lambda r: {
        "learner_id": r["learner"]["learner_id"], "batch_code": r["learner"]["batch_code"],
        "module": r["module"], "submitted_at_ist": r["ts"].isoformat(), **r["ratings"],
        "liked": r["liked"], "improve": r["improve"]}).to_csv(OUTPUT_DIR / "clean.csv", index=False)
    frame(result["rejected"], lambda r: {"reasons": "; ".join(r["reasons"])}).to_csv(
        OUTPUT_DIR / "rejected.csv", index=False)
    frame(result["duplicates"], lambda r: {"reason": r["dup_reason"]}).to_csv(
        OUTPUT_DIR / "duplicates.csv", index=False)
    info(f"CSV copies written to {OUTPUT_DIR.relative_to(ROOT)} (clean, rejected, duplicates) - not committed to Git")


# ---------------------------------------------------------------------------
# 5 + 6. Write to Supabase and verify
# ---------------------------------------------------------------------------
def connect():
    from dotenv import load_dotenv
    from supabase import create_client

    load_dotenv(ROOT / ".env.local")
    load_dotenv(ROOT / ".env")
    url = (os.getenv("NEXT_PUBLIC_SUPABASE_URL") or "").strip().rstrip("/")
    key = (os.getenv("SUPABASE_SECRET_KEY") or "").strip()
    if url.endswith("/rest/v1"):
        url = url[: -len("/rest/v1")]
    if not url or not key:
        raise ImportError_("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local "
                           "(see .env.example). Never commit that file.")
    return create_client(url, key)


def chunks(rows: list, size: int = 500):
    for start in range(0, len(rows), size):
        yield rows[start:start + size]


def count(db, table: str, column: str, **eq) -> int:
    q = db.table(table).select(column, count="exact")
    for col, val in eq.items():
        q = q.eq(col, val)
    return q.limit(1).execute().count or 0


def write_to_supabase(db, ref: dict, result: dict, workbook: Path) -> None:
    # Reference tables (upsert = insert new, update existing; ids stay stable)
    db.table("batches").upsert(ref["batches"], on_conflict="batch_code").execute()
    db.table("trainers").upsert([{"name": t} for t in ref["trainers"]], on_conflict="name").execute()
    db.table("modules").upsert([{"name": m} for m in ref["modules"]], on_conflict="name").execute()
    module_id = {r["name"]: r["module_id"] for r in db.table("modules").select("module_id,name").execute().data}
    trainer_id = {r["name"]: r["trainer_id"] for r in db.table("trainers").select("trainer_id,name").execute().data}

    alias_rows = []
    for key, name in ref["aliases"].items():
        seen = sorted(result["module_variants"].get(name, []))
        note = "Official name" + (f"; also matched in the data: {', '.join(seen)}" if seen else "")
        alias_rows.append({"alias_key": key, "module_id": module_id[name], "note": note})
    db.table("module_aliases").upsert(alias_rows, on_conflict="alias_key").execute()

    db.table("learners").upsert(ref["learners"], on_conflict="learner_id").execute()
    db.table("batch_modules").upsert(
        [{"batch_code": b["batch_code"], "module_id": module_id[b["module"]], "trainer_id": trainer_id[b["trainer"]]}
         for b in ref["batch_modules"]], on_conflict="batch_code,module_id").execute()
    bm_id = {(r["batch_code"], r["module_id"]): r["batch_module_id"]
             for r in db.table("batch_modules").select("batch_module_id,batch_code,module_id").execute().data}
    info("reference tables saved")

    # A portal submission always wins over a historical row for the same learner + module
    portal = {(r["learner_id"], r["batch_module_id"]) for r in
              db.table("feedback_responses").select("learner_id,batch_module_id").eq("source", "portal").execute().data}
    for rec in list(result["clean"]):
        key = (rec["learner"]["learner_id"], bm_id[(rec["learner"]["batch_code"], module_id[rec["module"]])])
        if key in portal:
            rec["dup_reason"] = "A newer response exists from the portal"
            result["clean"].remove(rec)
            result["duplicates"].append(rec)
            result["stats"]["accepted"] -= 1
            result["stats"]["duplicates"] += 1

    # Replace the historical rows (portal rows are untouched)
    db.table("feedback_responses").delete().eq("source", "historical").execute()
    db.table("rejected_responses").delete().gte("rejected_id", 0).execute()
    db.table("raw_feedback").delete().gte("raw_id", 0).execute()

    status = {rec["raw_id"]: ("accepted", None) for rec in result["clean"]}
    status.update({rec["raw_id"]: ("rejected", "; ".join(rec["reasons"])) for rec in result["rejected"]})
    status.update({rec["raw_id"]: ("duplicate", rec["dup_reason"]) for rec in result["duplicates"]})
    raw_rows = [{"raw_id": rec["raw_id"], **rec["raw"], "status": status[rec["raw_id"]][0],
                 "status_reason": status[rec["raw_id"]][1]} for rec in result["records"]]
    for part in chunks(raw_rows):
        db.table("raw_feedback").insert(part).execute()

    rejected_rows = [{"raw_id": rec["raw_id"], **rec["raw"], "reasons": rec["reasons"]} for rec in result["rejected"]]
    for part in chunks(rejected_rows):
        db.table("rejected_responses").insert(part).execute()

    clean_rows = [{
        "learner_id": rec["learner"]["learner_id"],
        "batch_code": rec["learner"]["batch_code"],
        "batch_module_id": bm_id[(rec["learner"]["batch_code"], module_id[rec["module"]])],
        **rec["ratings"],
        "liked": rec["liked"], "improve": rec["improve"],
        "submitted_at": rec["ts"].isoformat(),
        "source": "historical", "raw_id": rec["raw_id"],
    } for rec in result["clean"]]
    for part in chunks(clean_rows):
        db.table("feedback_responses").insert(part).execute()
    info(f"saved {len(raw_rows)} raw · {len(rejected_rows)} rejected · {len(clean_rows)} clean rows")

    s = result["stats"]
    details = {k: v for k, v in s.items() if k not in ("raw_rows", "accepted", "rejected", "duplicates")}
    details["workbook"] = workbook.name
    db.table("data_quality_log").insert({"raw_rows": s["raw_rows"], "accepted": s["accepted"],
                                         "rejected": s["rejected"], "duplicates": s["duplicates"],
                                         "details": details}).execute()


def verify(db, ref: dict, result: dict) -> None:
    s = result["stats"]
    expected = {
        ("batches", "batch_code", ()): len(ref["batches"]),
        ("learners", "learner_id", ()): len(ref["learners"]),
        ("trainers", "trainer_id", ()): len(ref["trainers"]),
        ("modules", "module_id", ()): len(ref["modules"]),
        ("batch_modules", "batch_module_id", ()): len(ref["batch_modules"]),
        ("raw_feedback", "raw_id", ()): s["raw_rows"],
        ("rejected_responses", "rejected_id", ()): s["rejected"],
        ("feedback_responses", "response_id", (("source", "historical"),)): s["accepted"],
    }
    # Reference tables must contain at least everything in the workbook. Rows added
    # outside it (by the team, or by the enrolment sync) are fine and just reported.
    reference = {"batches", "learners", "trainers", "modules", "batch_modules"}
    problems = []
    for (table, column, filters), want in expected.items():
        got = count(db, table, column, **dict(filters))
        label = table + (" (historical)" if filters else "")
        if table in reference:
            ok = got >= want
            note = "OK" + (f" (+{got - want} added outside the workbook)" if got > want else "") if ok else f"expected at least {want}"
        else:
            ok = got == want
            note = "OK" if ok else f"expected {want}"
        info(f"{label:<32} {got:>4}  {note}")
        if not ok:
            problems.append(f"{label}: {got} ({note})")

    total_clean = count(db, "feedback_responses", "response_id")
    linked = count(db, "feedback_enriched", "response_id")
    info(f"{'clean rows linked to learner+trainer':<32} {linked:>4}  {'OK' if linked == total_clean else 'MISSING LINKS'}")
    if linked != total_clean:
        problems.append("some clean rows are not linked to a learner, batch, course and trainer")
    if problems:
        raise ImportError_("Verification failed: " + "; ".join(problems))


def main() -> int:
    parser = argparse.ArgumentParser(description="Import and clean the course feedback workbook.")
    parser.add_argument("--file", type=Path, default=DEFAULT_WORKBOOK, help="path to the .xlsx workbook")
    parser.add_argument("--dry-run", action="store_true", help="clean only; write CSVs, do not touch the database")
    args = parser.parse_args()

    try:
        step(1, f"Reading {args.file.name}")
        sheets = read_workbook(args.file)

        step(2, "Building reference data")
        ref = build_reference(sheets)

        step(3, "Cleaning, validating and de-duplicating feedback")
        result = clean_feedback(sheets["Feedback_Responses"], ref)
        print_summary(result)
        write_csvs(result)

        if args.dry_run:
            print("\nDry run finished - nothing was written to the database.")
            return 0

        step(4, "Writing to Supabase")
        db = connect()
        write_to_supabase(db, ref, result, args.file)

        step(5, "Verifying in the database")
        verify(db, ref, result)
        s = result["stats"]
        print(f"\nDone. {s['raw_rows']} raw rows -> {s['accepted']} clean + {s['rejected']} rejected + "
              f"{s['duplicates']} duplicates.")
        return 0
    except ImportError_ as e:
        print(f"\nSTOPPED: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
