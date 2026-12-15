"""
test_learner_sync.py - try the learner sync API the way the enrolment system will.

Needs ENROLMENT_SYNC_TOKEN in .env.local (same value as in Vercel).
Run:  python scripts\\test_learner_sync.py https://course-feedback-portal-rho.vercel.app

It sends 1 connection test (GET) and 1 sync (POST) with 3 sample learners:
  - SYNCTEST01: new learner in DS-NOV26          -> created (updated if you run it twice)
  - SYNCTEST02: batch that does not exist         -> rejected
  - SYNCTEST03: email of an existing learner      -> rejected
Afterwards remove the test learner in Supabase SQL:
  delete from learners where learner_id = 'SYNCTEST01';
"""
import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass


def load_env() -> None:
    for name in (".env.local", ".env"):
        path = ROOT / name
        if path.exists():
            for line in path.read_text(encoding="utf-8").splitlines():
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def call(method: str, url: str, token: str, payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers={
        "Authorization": f"Bearer {token}",
        "Content-Type": "application/json",
    })
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read().decode())
        except ValueError:
            return e.code, {}


def main() -> int:
    load_env()
    if len(sys.argv) < 2:
        print("Usage: python scripts\\test_learner_sync.py https://<your-site>.vercel.app")
        return 1
    site = sys.argv[1].rstrip("/")
    token = os.getenv("ENROLMENT_SYNC_TOKEN", "").strip()
    if not token:
        print("Add ENROLMENT_SYNC_TOKEN=... to .env.local first (the same value as in Vercel).")
        return 1
    url = f"{site}/api/integrations/learners"

    status, body = call("GET", url, token)
    print(f"Connection test: HTTP {status} {body}")
    if status != 200:
        return 1

    sample = {"learners": [
        {"learner_id": "SYNCTEST01", "name": "Sync Test Learner", "email": "Sync.Test01@Example.com ",
         "phone": "9000099001", "batch_code": "ds-nov26"},
        {"learner_id": "SYNCTEST02", "name": "Future Batch Learner", "email": "sync.test02@example.com",
         "phone": "9000099002", "batch_code": "DS-JAN27"},
        {"learner_id": "SYNCTEST03", "name": "Email Copy", "email": "swathi.iyer@example.com",
         "phone": "9000099003", "batch_code": "DS-NOV26"},
    ]}
    status, body = call("POST", url, token, sample)
    print(f"\nSync: HTTP {status}")
    print("Summary:", body.get("summary"))
    for r in body.get("results", []):
        print(f"  row {r['row']}  {r['learner_id']:<11} {r['status']:<8} {r.get('reason', '')}")
    print("\nExpected: SYNCTEST01 created (or updated), SYNCTEST02 and SYNCTEST03 rejected.")
    print("Clean up in Supabase SQL:  delete from learners where learner_id = 'SYNCTEST01';")
    return 0


if __name__ == "__main__":
    sys.exit(main())
