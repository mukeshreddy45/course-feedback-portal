"""
test_cleaning_rules.py - quick checks that each rule handles the messy values
actually found in the workbook. Run:  python scripts/test_cleaning_rules.py
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from cleaning_rules import (  # noqa: E402
    check_rating, clean_comment, fix_module_name, is_valid_email_format,
    module_key, normalise_email, parse_timestamp,
)

ALIASES = {module_key(m): m for m in [
    "Python Basics", "Statistics", "Machine Learning", "HTML & CSS", "JavaScript", "React",
    "SEO", "Social Media Ads", "Google Analytics", "Prompt Engineering", "ML Fundamentals", "Deep Learning",
]}

CASES = [
    # (description, actual, expected)
    ("email: trailing space", normalise_email("harsh.mehta@example.com "), "harsh.mehta@example.com"),
    ("email: leading space", normalise_email(" sravya.kulkarni@example.com"), "sravya.kulkarni@example.com"),
    ("email: capitals", normalise_email("YASH.KUMAR@EXAMPLE.COM"), "yash.kumar@example.com"),
    ("email: blank", normalise_email(None), None),
    ("email: valid format", is_valid_email_format("guest123@example.com"), True),
    ("email: invalid format", is_valid_email_format("not-an-email"), False),
    ("module: Javascript", fix_module_name("Javascript", ALIASES), "JavaScript"),
    ("module: seo", fix_module_name("seo", ALIASES), "SEO"),
    ("module: DeepLearning", fix_module_name("DeepLearning", ALIASES), "Deep Learning"),
    ("module: react", fix_module_name("react", ALIASES), "React"),
    ("module: Machine learning", fix_module_name("Machine learning", ALIASES), "Machine Learning"),
    ("module: HTML & CSS kept", fix_module_name("HTML & CSS", ALIASES), "HTML & CSS"),
    ("module: unknown -> None (no guessing)", fix_module_name("Blockchain", ALIASES), None),
    ("date: DD/MM (day 01, month 11)", parse_timestamp("01/11/2026 13:35").strftime("%Y-%m-%d %H:%M"), "2026-11-01 13:35"),
    ("date: DD/MM (10/11 is 10 Nov)", parse_timestamp("10/11/2026 19:32").strftime("%Y-%m-%d"), "2026-11-10"),
    ("date: 'Oct 13, 2026 04:58 PM'", parse_timestamp("Oct 13, 2026 04:58 PM").strftime("%Y-%m-%d %H:%M"), "2026-10-13 16:58"),
    ("date: ISO", parse_timestamp("2026-12-02 18:14").strftime("%Y-%m-%d %H:%M"), "2026-12-02 18:14"),
    ("date: stored as IST (+05:30)", parse_timestamp("2026-12-02 18:14").isoformat()[-6:], "+05:30"),
    ("date: unreadable -> None", parse_timestamp("next tuesday"), None),
    ("rating: 4", check_rating("4", "Teaching"), (4, None)),
    ("rating: 4.0 from Excel", check_rating("4.0", "Content"), (4, None)),
    ("rating: 6 rejected", check_rating("6", "Teaching"), (None, "Teaching rating out of range (6)")),
    ("rating: 0 rejected", check_rating("0", "Pace"), (None, "Pace rating out of range (0)")),
    ("rating: blank rejected", check_rating(float("nan"), "Overall"), (None, "Missing Overall rating")),
    ("rating: 3.5 rejected", check_rating("3.5", "Pace"), (None, "Pace rating is not a whole number (3.5)")),
    ("comment: trimmed", clean_comment("  Good   examples "), "Good examples"),
    ("comment: blank -> None", clean_comment("   "), None),
]

failed = 0
for description, actual, expected in CASES:
    ok = actual == expected
    failed += not ok
    print(f"{'PASS' if ok else 'FAIL'}  {description}" + ("" if ok else f"  -> got {actual!r}, expected {expected!r}"))
print(f"\n{len(CASES) - failed}/{len(CASES)} passed")
sys.exit(1 if failed else 0)
