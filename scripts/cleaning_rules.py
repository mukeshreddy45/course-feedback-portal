"""
cleaning_rules.py - every cleaning and validation rule as a small, named function.

Each function takes one raw value from the workbook and returns a cleaned value,
or None / an error message when the value cannot be fixed. They are used by
import_workbook.py and checked by test_cleaning_rules.py.
"""
from __future__ import annotations

import math
import re
from datetime import datetime
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")

EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[a-z]{2,}$")

# The three date formats found in Feedback_Responses, tried in this order.
# DD/MM/YYYY is confirmed by the data: the first number is above 12 in 253 rows,
# while the second number never is.
DATE_FORMATS = [
    "%d/%m/%Y %H:%M",       # 01/11/2026 13:35        (467 rows)
    "%b %d, %Y %I:%M %p",   # Oct 13, 2026 04:58 PM   (3 rows)
    "%Y-%m-%d %H:%M",       # 2026-12-02 18:14        (3 rows)
    "%Y-%m-%d %H:%M:%S",    # same, with seconds (safety net)
]

RATING_COLUMNS = {
    "teaching": "Teaching (1-5)",
    "content": "Content (1-5)",
    "pace": "Pace (1-5)",
    "overall": "Overall (1-5)",
}


def is_blank(value) -> bool:
    """True for None, NaN and strings that are empty after trimming."""
    if value is None:
        return True
    if isinstance(value, float) and math.isnan(value):
        return True
    return str(value).strip() == ""


def normalise_email(value) -> str | None:
    """Trim spaces (outside and inside) and lowercase. Blank -> None."""
    if is_blank(value):
        return None
    return re.sub(r"\s+", "", str(value)).lower()


def is_valid_email_format(email: str) -> bool:
    return bool(EMAIL_PATTERN.match(email))


def module_key(value) -> str | None:
    """
    Key used to match module names: lowercase, letters and digits only.
    'DeepLearning', 'Deep Learning', 'deep-learning' -> 'deeplearning'.
    This is the alias_key stored in the module_aliases table.
    """
    if is_blank(value):
        return None
    key = re.sub(r"[^a-z0-9]", "", str(value).lower())
    return key or None


def fix_module_name(value, aliases: dict[str, str]) -> str | None:
    """Map a raw module name to its official name using the alias table. Unknown -> None."""
    key = module_key(value)
    return aliases.get(key) if key else None


def parse_timestamp(value) -> datetime | None:
    """Parse any of the known date formats and attach the IST time zone. Unreadable -> None."""
    if is_blank(value):
        return None
    if isinstance(value, datetime):
        return value.replace(tzinfo=IST) if value.tzinfo is None else value
    text = re.sub(r"\s+", " ", str(value).strip())
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(text, fmt).replace(tzinfo=IST)
        except ValueError:
            continue
    return None


def check_rating(value, label: str) -> tuple[int | None, str | None]:
    """
    Ratings must be whole numbers from 1 to 5.
    Returns (rating, None) when valid, or (None, reason) when not.
    """
    if is_blank(value):
        return None, f"Missing {label} rating"
    try:
        number = float(str(value).strip())
    except ValueError:
        return None, f"{label} rating is not a number ({value})"
    if not number.is_integer():
        return None, f"{label} rating is not a whole number ({value})"
    if not 1 <= number <= 5:
        return None, f"{label} rating out of range ({int(number)})"
    return int(number), None


def clean_comment(value) -> str | None:
    """Optional comments: trim spaces; blank becomes None."""
    if is_blank(value):
        return None
    return re.sub(r"\s+", " ", str(value)).strip()


def raw_text(value) -> str | None:
    """Original cell value as text, exactly as stored (for raw and rejected tables)."""
    if is_blank(value) and not (isinstance(value, str) and value != ""):
        return None
    return str(value)
