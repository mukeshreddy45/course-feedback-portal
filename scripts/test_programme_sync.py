"""
test_programme_sync.py - try the programme sync API the way the LMS will.

Needs ENROLMENT_SYNC_TOKEN in .env.local (same value as in Vercel; one token for both add-ons).
Run:  python scripts\\test_programme_sync.py https://course-feedback-portal-rho.vercel.app

It sends 1 connection test (GET) and 1 sync (POST) with 2 sample batches:
  - TEST-SYNC1: new test batch with 2 known modules  -> created (unchanged if you run it again)
  - DS-NOV26 with a different course                  -> rejected, nothing changes
Afterwards remove the test batch in Supabase SQL:
  delete from batch_modules where batch_code = 'TEST-SYNC1';
  delete from batches where batch_code = 'TEST-SYNC1';
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_learner_sync import call, load_env  # same helpers  # noqa: E402

import os  # noqa: E402

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass


def main() -> int:
    load_env()
    if len(sys.argv) < 2:
        print("Usage: python scripts\\test_programme_sync.py https://<your-site>.vercel.app")
        return 1
    site = sys.argv[1].rstrip("/")
    token = os.getenv("ENROLMENT_SYNC_TOKEN", "").strip()
    if not token:
        print("Add ENROLMENT_SYNC_TOKEN=... to .env.local first (the same value as in Vercel).")
        return 1
    url = f"{site}/api/integrations/programme"

    status, body = call("GET", url, token)
    print(f"Connection test: HTTP {status} {body}")
    if status != 200:
        return 1

    sample = {"batches": [
        {"batch_code": "test-sync1", "course": "Data Science", "start_date": "2026-12-01", "modules": [
            {"module": "python basics", "trainer": "Ananya Rao", "position": 1,
             "starts_on": "2026-12-01", "ends_on": "2026-12-14"},
            {"module": "Machine-Learning", "trainer": "Sameer Khan", "position": 2,
             "starts_on": "2027-06-01"},
        ]},
        {"batch_code": "DS-NOV26", "course": "Marketing", "start_date": "2026-11-02", "modules": [
            {"module": "SEO", "trainer": "Priya Menon"},
        ]},
    ]}
    status, body = call("POST", url, token, sample)
    print(f"\nSync: HTTP {status}")
    print("Summary:", body.get("summary"))
    for r in body.get("results", []):
        print(f"  row {r['row']}  {r['batch_code']:<11} {r['status']:<9} {r.get('reason', '')}")
        for c in r.get("changes", []):
            print(f"      - {c}")
    print("\nExpected: TEST-SYNC1 created (or unchanged), DS-NOV26 rejected (course cannot change).")
    print("Clean up in Supabase SQL:")
    print("  delete from batch_modules where batch_code = 'TEST-SYNC1';")
    print("  delete from batches where batch_code = 'TEST-SYNC1';")
    return 0


if __name__ == "__main__":
    sys.exit(main())
