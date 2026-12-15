"""
run_backfill.py - tag all comments by calling the tag-comments Edge Function
repeatedly until it reports "done". Each call does a small batch (free-plan limit).

Needs in .env.local:  NEXT_PUBLIC_SUPABASE_URL  and  TAG_COMMENTS_TOKEN
Run:  python scripts\\run_backfill.py
"""
import json
import os
import sys
import time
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
        if not path.exists():
            continue
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, value = line.split("=", 1)
                os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def call(url: str, token: str, budget: int) -> tuple[int, dict]:
    req = urllib.request.Request(
        url,
        data=json.dumps({"mode": "backfill", "budget": budget}).encode(),
        headers={"Content-Type": "application/json", "x-echo-token": token},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=150) as r:
            return r.status, json.loads(r.read().decode() or "{}")
    except urllib.error.HTTPError as e:
        body = e.read().decode()
        try:
            return e.code, json.loads(body)
        except ValueError:
            return e.code, {"error": body[:300]}


def main() -> int:
    load_env()
    base = (os.getenv("NEXT_PUBLIC_SUPABASE_URL") or "").strip().rstrip("/").removesuffix("/rest/v1")
    token = (os.getenv("TAG_COMMENTS_TOKEN") or "").strip()
    if not base or not token:
        print("Add NEXT_PUBLIC_SUPABASE_URL and TAG_COMMENTS_TOKEN to .env.local first.")
        return 1
    url = f"{base}/functions/v1/tag-comments"
    budget, failures = 6, 0
    for attempt in range(1, 121):
        status, body = call(url, token, budget)
        if status == 200 and body.get("status") == "done":
            print(f"[{attempt}] done")
            print(json.dumps({k: body.get(k) for k in ("average_best_score", "settings", "tags_by_theme")}, indent=2))
            return 0
        if status == 200:
            left = body.get("theme_examples_remaining", body.get("comments_remaining"))
            print(f"[{attempt}] {body.get('status')} - remaining: {left}")
            failures = 0
        elif status == 546 or (status >= 500 and "RESOURCE" in json.dumps(body)):
            budget = max(1, budget // 2)
            failures += 1
            print(f"[{attempt}] compute limit hit - retrying with smaller batches ({budget})")
            if failures > 6:
                print("Still hitting the limit with batch size 1. Stop and check the function logs.")
                return 1
        else:
            print(f"[{attempt}] HTTP {status}: {body}")
            return 1
        time.sleep(1)
    print("Stopped after 120 calls without finishing.")
    return 1


if __name__ == "__main__":
    sys.exit(main())
