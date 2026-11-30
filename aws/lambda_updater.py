"""
AWS Lambda Daily Updater for collect-life (Python 3.14, stdlib + boto3 ONLY).
Strict $0 Cost Rule: Zero paid APIs, zero Bedrock, zero pip packages, zero SMS.

Triggered daily by Amazon EventBridge:
  1. Active Multi-Source Search: Queries free public feeds & targeted Google News RSS
     across Scholarships, Hackathons/Competitions, Company Vacancies, and Free Courses.
  2. 3-Step Exact Deadline Extraction:
     (1) Parse <script type="application/ld+json"> (endDate, validThrough) from target pages.
     (2) Fallback to keyword-anchored regex around last date, deadline, closes on, apply by, ends.
     (3) Safety net: "Check official link" with a 14-day TTL from publishedAt.
  3. Auto-Expiry & Publishing:
     Deduplicates entries, drops expired items, tags urgency ("Closing Soon"),
     and writes data/challenges.json, data/scholarships.json, and data/courses.json
     to S3 bucket "collect-life" with Cache-Control: max-age=300.
  4. Optional SNS Email Digest:
     Publishes a single daily digest to SNS_TOPIC_ARN when high-priority deadlines are <= 3 days away.
"""

from __future__ import annotations

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
import hashlib
import html
import json
import logging
import os
import re
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import quote_plus, urlparse
from urllib.request import Request, urlopen
import xml.etree.ElementTree as ET

logger = logging.getLogger(__name__)
if not logger.handlers:
    logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"))

DEFAULT_S3_BUCKET = "collect-life"
DEFAULT_CACHE_CONTROL = "max-age=300"
CHALLENGES_S3_KEY = "data/challenges.json"
SCHOLARSHIPS_S3_KEY = "data/scholarships.json"
COURSES_S3_KEY = "data/courses.json"

REQUEST_TIMEOUT_SECONDS = 7
HTML_MAX_BYTES = 262_144
DEFAULT_TTL_DAYS = 14
CLOSING_SOON_DAYS = 7
SNS_ALERT_WINDOW_DAYS = 3
USER_AGENT = "collect-life-updater/2.0 (+https://github.com/jhasudhanshu999-eng/collect-life)"

CATEGORIES: list[dict[str, Any]] = [
    {
        "id": "coding-programming",
        "name": "Coding & Programming",
        "subcategories": [
            "Hackathon",
            "Competitive Coding",
            "Tech Vacancies & Internships",
        ],
    },
    {
        "id": "art-craft",
        "name": "Art & Craft",
        "subcategories": [
            "Drawing",
            "Illustration & Design Contests",
            "Creative Roles & Internships",
        ],
    },
    {
        "id": "engineering-core",
        "name": "Engineering & Core",
        "subcategories": [
            "Hardware & Robotics Competitions",
            "Core Engineering Vacancies",
        ],
    },
    {
        "id": "business-management",
        "name": "Business & Management",
        "subcategories": [
            "Case Study Competitions",
            "Pitch Contests",
            "Business & Analyst Vacancies",
        ],
    },
]

# Free zero-key Google News RSS search queries across all 4 opportunity pillars
CHALLENGE_QUERIES: list[dict[str, str]] = [
    {
        "categoryId": "coding-programming",
        "subcategory": "Hackathon",
        "kind": "competition",
        "query": '("hackathon" OR "coding challenge" OR "Smart India Hackathon") students registration India',
        "defaultEligibility": "College & university students interested in software, AI, or product building",
        "defaultReward": "Cash prizes, mentorship & fast-track interviews (check official link)",
    },
    {
        "categoryId": "coding-programming",
        "subcategory": "Competitive Coding",
        "kind": "competition",
        "query": '("competitive programming" OR "coding contest" OR "ICPC" OR "Codeforces") students',
        "defaultEligibility": "Students across B.Tech, B.Sc, BCA, MCA & M.Tech programs",
        "defaultReward": "Prizes, rankings & technical hiring opportunities",
    },
    {
        "categoryId": "coding-programming",
        "subcategory": "Tech Vacancies & Internships",
        "kind": "vacancy",
        "query": '("software engineer intern" OR "fresher hiring" OR "campus recruitment") ("developer" OR "cloud" OR "tech") India',
        "defaultEligibility": "Pre-final / final year CS, IT & engineering students or fresh graduates",
        "defaultReward": "Paid internship stipend / CTC package (check official link)",
    },
    {
        "categoryId": "art-craft",
        "subcategory": "Drawing",
        "kind": "competition",
        "query": '("drawing competition" OR "painting competition" OR "sketching contest") students India',
        "defaultEligibility": "School, college & fine-arts students",
        "defaultReward": "Cash awards, certificates & gallery showcase",
    },
    {
        "categoryId": "art-craft",
        "subcategory": "Illustration & Design Contests",
        "kind": "competition",
        "query": '("design competition" OR "illustration contest" OR "UI UX challenge") students',
        "defaultEligibility": "Design, arts & interdisciplinary college students",
        "defaultReward": "Design grants, software licenses & portfolio spotlight",
    },
    {
        "categoryId": "art-craft",
        "subcategory": "Creative Roles & Internships",
        "kind": "vacancy",
        "query": '("UI UX intern" OR "product design intern" OR "graphic designer hiring") fresher India',
        "defaultEligibility": "B.Des, BFA, creative arts students & portfolio-ready applicants",
        "defaultReward": "Paid creative stipend / entry-level package",
    },
    {
        "categoryId": "engineering-core",
        "subcategory": "Hardware & Robotics Competitions",
        "kind": "competition",
        "query": '("robotics competition" OR "hardware hackathon" OR "EV challenge" OR "Robocon") engineering students India',
        "defaultEligibility": "Mechanical, ECE, EEE, Mechatronics & Diploma/B.Tech student teams",
        "defaultReward": "Hardware grants, prize pool & OEM mentorship",
    },
    {
        "categoryId": "engineering-core",
        "subcategory": "Core Engineering Vacancies",
        "kind": "vacancy",
        "query": '("Graduate Engineer Trainee" OR "VLSI intern" OR "embedded internship" OR "mechanical engineer hiring") India',
        "defaultEligibility": "Final / pre-final year Mechanical, Electrical, ECE, Civil & core branches",
        "defaultReward": "Trainee CTC / core engineering stipend (check official link)",
    },
    {
        "categoryId": "business-management",
        "subcategory": "Case Study Competitions",
        "kind": "competition",
        "query": '("case study competition" OR "case challenge" OR "B-school competition") students India',
        "defaultEligibility": "UG & PG students (BBA, B.Com, Economics, B.Tech, MBA/PGDM)",
        "defaultReward": "Cash prizes & Pre-Placement Interviews (PPIs)",
    },
    {
        "categoryId": "business-management",
        "subcategory": "Pitch Contests",
        "kind": "competition",
        "query": '("pitch competition" OR "startup pitch" OR "entrepreneurship challenge") students India',
        "defaultEligibility": "Student founders & campus innovators with an idea or MVP",
        "defaultReward": "Equity-free grants, cloud credits & investor demo access",
    },
    {
        "categoryId": "business-management",
        "subcategory": "Business & Analyst Vacancies",
        "kind": "vacancy",
        "query": '("business analyst intern" OR "management trainee" OR "analyst hiring") freshers India',
        "defaultEligibility": "Final-year graduates & postgraduates strong in analytics, Excel, SQL or strategy",
        "defaultReward": "Analyst stipend / Management Trainee CTC (check official link)",
    },
]

SCHOLARSHIP_QUERIES: list[dict[str, str]] = [
    {
        "query": '("scholarship" OR "post matric scholarship" OR "merit scholarship") students apply India',
        "branch": "ALL",
    },
    {
        "query": '("AICTE Pragati" OR "NSP scholarship" OR "STEM scholarship") engineering college India',
        "branch": "Coding & Programming",
    },
]

COURSE_QUERIES: list[dict[str, str]] = [
    {
        "query": '("NPTEL" OR "SWAYAM") free online courses IIT registration',
        "platform": "NPTEL / SWAYAM",
        "categoryId": "coding-programming",
    },
    {
        "query": '("Harvard CS50" OR "freeCodeCamp" OR "MIT OpenCourseWare" OR "Coursera free") course students',
        "platform": "Open Education",
        "categoryId": "coding-programming",
    },
]

# Compiled regex helpers
_TAG_RE = re.compile(r"<[^>]+>")
_WS_RE = re.compile(r"\s+")
_JSON_LD_RE = re.compile(
    r'<script[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
    re.IGNORECASE | re.DOTALL,
)
_DATE_FRAGMENT = (
    r"(?:"
    r"202[5-9]-\d{2}-\d{2}|"
    r"[0-3]?\d\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
    r"Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+202[5-9]|"
    r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
    r"Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+[0-3]?\d,?\s+202[5-9]|"
    r"[0-3]?\d[/-][01]?\d[/-]202[5-9]"
    r")"
)
_ANCHORED_DEADLINE_RE = re.compile(
    rf"\b(?:last\s+date(?:\s+to\s+apply)?|deadline|closes\s+on|apply\s+by|apply\s+before|ends\s+on|ends)"
    rf"[\s:\-–]{{0,18}}(?:is\s+|on\s+|by\s+)?({_DATE_FRAGMENT})\b",
    re.IGNORECASE,
)
_ISO_DATE_RE = re.compile(r"\b(202[5-9]|203\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?=\D|$)")
_DMY_MONTH_RE = re.compile(
    r"\b([0-3]?\d)\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
    r"Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
    r"\s+(202[5-9]|203\d)\b",
    re.IGNORECASE,
)
_MDY_MONTH_RE = re.compile(
    r"\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|"
    r"Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
    r"\s+([0-3]?\d),?\s+(202[5-9]|203\d)\b",
    re.IGNORECASE,
)
_SLASH_DATE_RE = re.compile(r"\b([0-3]?\d)[/-]([01]?\d)[/-](202[5-9]|203\d)\b")
_MONTH_MAP = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12,
}
_MONEY_RE = re.compile(
    r"((?:₹|Rs\.?|INR|\$|USD)\s?[\d,]+(?:\.\d+)?\s*(?:LPA|Lakh|Lakhs|Crore|Cr|k|K|million|M)?(?:/month|/yr|/year)?|"
    r"\b\d+(?:\.\d+)?\s*(?:LPA|Lakh|Lakhs)(?:/month|/yr|/year)?\b)",
    re.IGNORECASE,
)
_OPPORTUNITY_SIGNAL_RE = re.compile(
    r"\b(hackathon|contest|competition|challenge|olympiad|buildathon|pitch|case\s+study|"
    r"drawing|painting|sketching|design|illustration|robotics|robocon|intern|internship|"
    r"hiring|recruit|recruitment|vacancy|vacancies|job|jobs|trainee|fellowship|opening|"
    r"apply|registration|registrations|fellow|awards?|scholarship|grant|nptel|swayam|cs50|course)\b",
    re.IGNORECASE,
)
_NOISE_HEADLINE_RE = re.compile(
    r"^(which\s+specialisation|top\s+\d+\s+reasons|how\s+to\s+dress|salary\s+negotiation\s+tips)\b",
    re.IGNORECASE,
)
_CITY_LIST = [
    "Bengaluru", "Bangalore", "Mumbai", "Delhi", "New Delhi", "Gurugram", "Noida",
    "Hyderabad", "Pune", "Chennai", "Kolkata", "Ahmedabad", "Jaipur", "Chandigarh",
    "India", "Remote", "Global",
]


def clean_html_text(raw: str | None) -> str:
    """Strips HTML tags, unescapes entities, and normalizes whitespace."""
    if not raw:
        return ""
    unescaped = html.unescape(raw)
    without_tags = _TAG_RE.sub(" ", unescaped)
    return _WS_RE.sub(" ", without_tags).strip()


def split_google_news_title(raw_title: str) -> tuple[str, str]:
    """Google News titles typically end with ' - Publisher Name'."""
    cleaned = clean_html_text(raw_title)
    if " - " in cleaned:
        headline, publisher = cleaned.rsplit(" - ", 1)
        if headline and publisher:
            return headline.strip(), publisher.strip()
    return cleaned, ""


def is_safe_http_url(url: str | None) -> bool:
    """Allows only valid http:// or https:// URLs."""
    if not url:
        return False
    parsed = urlparse(url.strip())
    return parsed.scheme in {"http", "https"} and bool(parsed.netloc)


def is_relevant_opportunity(title: str, snippet: str = "") -> bool:
    """Filters out off-topic advice headlines lacking opportunity signals."""
    if _NOISE_HEADLINE_RE.search(title.strip()):
        return False
    return bool(_OPPORTUNITY_SIGNAL_RE.search(f"{title} {snippet}"))


def parse_rfc2822_to_iso(pub_date: str | None, fallback_iso: str) -> str:
    """Converts RFC 2822 / ISO RSS date strings into ISO-8601 UTC string."""
    if not pub_date:
        return fallback_iso
    text = pub_date.strip()
    try:
        dt = parsedate_to_datetime(text)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except (TypeError, ValueError, IndexError):
        pass
    try:
        dt = datetime.fromisoformat(text.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    except ValueError:
        return fallback_iso


def normalize_date_string(raw_date: str | None) -> str:
    """Normalizes common date formats into strict YYYY-MM-DD, or empty string."""
    if not raw_date or not isinstance(raw_date, str):
        return ""
    text = raw_date.strip()

    iso_match = _ISO_DATE_RE.search(text)
    if iso_match:
        return iso_match.group(0)

    dmy = _DMY_MONTH_RE.search(text)
    if dmy:
        day = int(dmy.group(1))
        month_num = _MONTH_MAP.get(dmy.group(2)[:3].lower())
        year = int(dmy.group(3))
        if month_num:
            try:
                return datetime(year, month_num, day, tzinfo=timezone.utc).strftime("%Y-%m-%d")
            except ValueError:
                return ""

    mdy = _MDY_MONTH_RE.search(text)
    if mdy:
        month_num = _MONTH_MAP.get(mdy.group(1)[:3].lower())
        day = int(mdy.group(2))
        year = int(mdy.group(3))
        if month_num:
            try:
                return datetime(year, month_num, day, tzinfo=timezone.utc).strftime("%Y-%m-%d")
            except ValueError:
                return ""

    slash = _SLASH_DATE_RE.search(text)
    if slash:
        first, second, year = int(slash.group(1)), int(slash.group(2)), int(slash.group(3))
        day, month_num = (first, second) if first <= 31 and second <= 12 else (second, first)
        try:
            return datetime(year, month_num, day, tzinfo=timezone.utc).strftime("%Y-%m-%d")
        except ValueError:
            return ""

    return ""


def _find_json_ld_deadline(node: Any) -> str:
    """Recursively extracts endDate or validThrough from JSON-LD objects/arrays."""
    if isinstance(node, list):
        for child in node:
            found = _find_json_ld_deadline(child)
            if found:
                return found
    elif isinstance(node, dict):
        for key in ("validThrough", "endDate", "applicationDeadline"):
            val = node.get(key)
            if isinstance(val, str):
                norm = normalize_date_string(val)
                if norm:
                    return norm
        if "@graph" in node:
            found = _find_json_ld_deadline(node["@graph"])
            if found:
                return found
        for val in node.values():
            if isinstance(val, (dict, list)):
                found = _find_json_ld_deadline(val)
                if found:
                    return found
    return ""


def extract_deadline_from_json_ld(html_text: str) -> str:
    """Step 1: Parse <script type='application/ld+json'> for endDate / validThrough."""
    if not html_text:
        return ""
    for block in _JSON_LD_RE.findall(html_text):
        cleaned = block.strip()
        if not cleaned:
            continue
        try:
            parsed = json.loads(cleaned)
        except json.JSONDecodeError:
            continue
        found = _find_json_ld_deadline(parsed)
        if found:
            return found
    return ""


def extract_deadline_by_keyword_regex(text: str) -> str:
    """Step 2: Keyword-anchored regex scan around last date / deadline / closes on / apply by / ends."""
    if not text:
        return ""
    anchored = _ANCHORED_DEADLINE_RE.search(text)
    if anchored:
        norm = normalize_date_string(anchored.group(1))
        if norm:
            return norm
    return normalize_date_string(text)


def fetch_page_html(url: str) -> str:
    """Fetches limited target page HTML for JSON-LD / deadline extraction with graceful failure."""
    if not is_safe_http_url(url):
        return ""
    try:
        req = Request(url, headers={"User-Agent": USER_AGENT})
        with urlopen(req, timeout=REQUEST_TIMEOUT_SECONDS) as resp:
            ctype = (resp.headers.get("Content-Type") or "").lower()
            if "html" not in ctype and "text" not in ctype:
                return ""
            raw = resp.read(HTML_MAX_BYTES)
            return raw.decode("utf-8", errors="ignore")
    except Exception:
        return ""


def compute_ttl_expires_at(published_iso: str, ttl_days: int = DEFAULT_TTL_DAYS) -> str:
    """Computes ISO UTC expiration timestamp 14 days from publishedAt."""
    try:
        dt = datetime.fromisoformat(published_iso.replace("Z", "+00:00"))
    except ValueError:
        dt = datetime.now(timezone.utc)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return (dt + timedelta(days=ttl_days)).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def extract_exact_deadline(
    url: str,
    text: str,
    published_iso: str,
    fetch_target_page: bool = False,
) -> tuple[str, str]:
    """
    3-Step Exact Deadline Extraction:
      1. Parse <script type="application/ld+json"> (endDate, validThrough) from target page.
      2. Fallback to keyword-anchored regex around last date, deadline, closes on, apply by, ends.
      3. Safety net: "Check official link" with 14-day TTL from publishedAt.
    Returns (deadline_str, ttl_expires_at_iso).
    """
    page_html = fetch_page_html(url) if fetch_target_page else ""

    if page_html:
        ld_date = extract_deadline_from_json_ld(page_html)
        if ld_date:
            return ld_date, ""

    regex_date = extract_deadline_by_keyword_regex(text)
    if regex_date:
        return regex_date, ""

    if page_html:
        page_text = clean_html_text(page_html)
        page_regex_date = extract_deadline_by_keyword_regex(page_text)
        if page_regex_date:
            return page_regex_date, ""

    return "Check official link", compute_ttl_expires_at(published_iso, DEFAULT_TTL_DAYS)


def extract_deadline(text: str) -> str:
    """Backward-compatible wrapper for text-only deadline extraction."""
    found = extract_deadline_by_keyword_regex(text)
    return found if found else "Check official link"


def get_days_until(deadline_str: str, reference_dt: datetime | None = None) -> int | None:
    """Returns integer days remaining for YYYY-MM-DD, else None."""
    if not deadline_str or not _ISO_DATE_RE.fullmatch(deadline_str.strip()):
        return None
    ref = reference_dt or datetime.now(timezone.utc)
    target = datetime.strptime(deadline_str.strip(), "%Y-%m-%d").date()
    return (target - ref.date()).days


def is_item_expired(item: dict[str, Any], reference_dt: datetime | None = None) -> bool:
    """
    Auto-expiry rule:
      - If deadline is YYYY-MM-DD and strictly before today -> expired.
      - If deadline is "Check official link" and ttlExpiresAt (or publishedAt + 14d) < now -> expired.
    """
    ref = reference_dt or datetime.now(timezone.utc)
    if ref.tzinfo is None:
        ref = ref.replace(tzinfo=timezone.utc)

    deadline = str(item.get("deadline") or "").strip()
    days_left = get_days_until(deadline, ref)
    if days_left is not None:
        return days_left < 0

    ttl_raw = item.get("ttlExpiresAt") or (
        compute_ttl_expires_at(str(item.get("publishedAt") or ""), DEFAULT_TTL_DAYS)
        if item.get("publishedAt")
        else ""
    )
    if ttl_raw:
        try:
            ttl_dt = datetime.fromisoformat(str(ttl_raw).replace("Z", "+00:00"))
            if ttl_dt.tzinfo is None:
                ttl_dt = ttl_dt.replace(tzinfo=timezone.utc)
            return ttl_dt < ref
        except ValueError:
            return False
    return False


def tag_urgency(item: dict[str, Any], reference_dt: datetime | None = None) -> dict[str, Any]:
    """Adds closingSoon / urgencyTag metadata when deadline is <= 7 days away."""
    days_left = get_days_until(str(item.get("deadline") or ""), reference_dt)
    is_soon = days_left is not None and 0 <= days_left <= CLOSING_SOON_DAYS
    enriched = dict(item)
    if is_soon:
        enriched["urgencyTag"] = "Closing Soon"
        enriched["closingSoon"] = True
    else:
        enriched.pop("urgencyTag", None)
        enriched["closingSoon"] = False
    return enriched


def infer_mode_and_location(text: str) -> tuple[str, str]:
    lower = text.lower()
    has_online = any(word in lower for word in ("online", "virtual", "remote", "webinar"))
    has_offline = any(word in lower for word in ("in-person", "offline", "on-site", "onsite", "campus"))

    if "hybrid" in lower or (has_online and has_offline):
        mode = "Hybrid"
    elif has_offline:
        mode = "Offline"
    else:
        mode = "Online"

    matched_cities = [city for city in _CITY_LIST if re.search(rf"\b{re.escape(city)}\b", text, re.IGNORECASE)]
    if matched_cities:
        location = ", ".join(list(dict.fromkeys(matched_cities))[:2])
    elif mode == "Online":
        location = "Remote / Online"
    else:
        location = "India (Check official link)"
    return mode, location


def infer_kind(text: str, default_kind: str) -> str:
    lower = text.lower()
    vacancy_hits = sum(
        1 for kw in ("vacancy", "vacancies", "hiring", "recruit", "internship", "intern ", "trainee", "job ", "jobs", "opening", "graduate engineer")
        if kw in lower
    )
    competition_hits = sum(
        1 for kw in ("hackathon", "contest", "competition", "olympiad", "challenge", "buildathon", "pitch", "case study", "drawing")
        if kw in lower
    )
    if vacancy_hits > competition_hits:
        return "vacancy"
    if competition_hits > vacancy_hits:
        return "competition"
    return default_kind


def extract_reward_or_package(text: str, default_reward: str) -> str:
    match = _MONEY_RE.search(text)
    if match:
        return f"{match.group(1).strip()} (see official link)"
    return default_reward


def extract_tags(text: str, category_id: str, subcategory: str, kind: str) -> list[str]:
    tags: list[str] = [subcategory, "Vacancy" if kind == "vacancy" else "Competition"]
    keyword_tags = [
        ("hackathon", "Hackathon"), ("internship", "Internship"), ("python", "Python"),
        ("java", "Java"), ("react", "React"), ("aws", "AWS"), ("cloud", "Cloud"),
        ("ai", "AI"), ("robotics", "Robotics"), ("iot", "IoT"), ("vlsi", "VLSI"),
        ("design", "Design"), ("illustration", "Illustration"), ("drawing", "Drawing"),
        ("finance", "Finance"), ("analyst", "Analytics"), ("startup", "Startup"), ("india", "India"),
    ]
    lower = text.lower()
    for needle, label in keyword_tags:
        if re.search(rf"\b{re.escape(needle)}\b", lower) and label not in tags:
            tags.append(label)
        if len(tags) >= 5:
            break
    if len(tags) < 3 and category_id not in tags:
        tags.append(category_id.replace("-", " ").title())
    return tags[:5]


def make_stable_id(prefix: str, title: str, url: str) -> str:
    digest = hashlib.sha256(f"{prefix}|{title.lower()}|{url}".encode("utf-8")).hexdigest()[:10]
    return f"{prefix[:4]}-{digest}"


def build_summary(title: str, snippet: str, organizer: str, kind: str) -> str:
    if snippet and snippet.lower() != title.lower():
        clean_snip = snippet.rstrip(".")
        if len(clean_snip) > 190:
            return clean_snip[:187].rstrip() + "..."
        return f"{clean_snip}."
    kind_phrase = "student vacancy / internship update" if kind == "vacancy" else "student competition / hackathon update"
    return f"Discovered {kind_phrase} from {organizer or 'official feed'}. Open details for eligibility and apply link."


def build_full_details(
    title: str,
    snippet: str,
    organizer: str,
    source: str,
    subcategory: str,
    kind: str,
    deadline: str,
    eligibility: str,
) -> str:
    kind_label = "Vacancy / Internship Opportunity" if kind == "vacancy" else "Competition / Challenge"
    overview = snippet if snippet and snippet.lower() != title.lower() else title
    return (
        f"{overview}\n\n"
        f"Opportunity Overview:\n"
        f"- Track: {subcategory} ({kind_label})\n"
        f"- Highlighted Organizer / Publisher: {organizer or source}\n"
        f"- Target Eligibility: {eligibility}\n"
        f"- Deadline Status: {deadline}\n\n"
        f"Next Steps:\n"
        f"- Review official eligibility rules and deadlines via the official apply link."
    )


def parse_google_rss_xml(xml_bytes: bytes) -> list[dict[str, str]]:
    """Parses Google News / standard RSS XML into raw feed dicts."""
    root = ET.fromstring(xml_bytes)
    items: list[dict[str, str]] = []
    for item_el in root.findall("./channel/item"):
        raw_title = item_el.findtext("title") or ""
        link = (item_el.findtext("link") or "").strip()
        pub_date = (item_el.findtext("pubDate") or "").strip()
        raw_desc = item_el.findtext("description") or ""
        source_el = item_el.find("source")
        source_name = (source_el.text or "").strip() if source_el is not None else ""

        headline, title_publisher = split_google_news_title(raw_title)
        snippet = clean_html_text(raw_desc)
        if title_publisher and snippet.endswith(title_publisher):
            snippet = snippet[: -len(title_publisher)].strip()

        if headline and is_safe_http_url(link):
            items.append(
                {
                    "title": headline,
                    "url": link,
                    "pubDate": pub_date,
                    "snippet": snippet,
                    "source": source_name or title_publisher or "Google News RSS",
                }
            )
    return items


def fetch_google_news_rss(query: str, max_results: int = 5) -> list[dict[str, str]]:
    """Zero-key search via Google News RSS feed."""
    encoded = quote_plus(query)
    rss_url = f"https://news.google.com/rss/search?q={encoded}&hl=en-IN&gl=IN&ceid=IN:en"
    req = Request(rss_url, headers={"User-Agent": USER_AGENT})
    with urlopen(req, timeout=REQUEST_TIMEOUT_SECONDS) as resp:
        xml_bytes = resp.read()
    return parse_google_rss_xml(xml_bytes)[:max_results]


def normalize_raw_item(
    raw: dict[str, str],
    query_cfg: dict[str, str],
    now_iso: str,
    fetch_target_page: bool = False,
) -> dict[str, Any]:
    title = raw["title"]
    snippet = raw.get("snippet", "")
    url = raw["url"]
    source = raw.get("source") or "Web Search"
    combined_text = f"{title} {snippet}"
    published_at = parse_rfc2822_to_iso(raw.get("pubDate"), now_iso)

    kind = infer_kind(combined_text, query_cfg["kind"])
    deadline, ttl_expires = extract_exact_deadline(
        url=url,
        text=combined_text,
        published_iso=published_at,
        fetch_target_page=fetch_target_page,
    )
    mode, location = infer_mode_and_location(combined_text)
    reward = extract_reward_or_package(combined_text, query_cfg["defaultReward"])
    organizer = source
    eligibility = query_cfg["defaultEligibility"]
    tags = extract_tags(combined_text, query_cfg["categoryId"], query_cfg["subcategory"], kind)

    item: dict[str, Any] = {
        "id": make_stable_id(query_cfg["categoryId"], title, url),
        "categoryId": query_cfg["categoryId"],
        "subcategory": query_cfg["subcategory"],
        "kind": kind,
        "title": title,
        "organizer": organizer,
        "deadline": deadline,
        "mode": mode,
        "location": location,
        "eligibility": eligibility,
        "rewardOrPackage": reward,
        "summary": build_summary(title, snippet, organizer, kind),
        "fullDetails": build_full_details(
            title=title,
            snippet=snippet,
            organizer=organizer,
            source=source,
            subcategory=query_cfg["subcategory"],
            kind=kind,
            deadline=deadline,
            eligibility=eligibility,
        ),
        "tags": tags,
        "applyUrl": url,
        "source": source,
        "publishedAt": published_at,
    }
    if ttl_expires:
        item["ttlExpiresAt"] = ttl_expires
    return tag_urgency(item)


def normalize_scholarship_item(
    raw: dict[str, str],
    branch: str,
    now_iso: str,
    fetch_target_page: bool = False,
) -> dict[str, Any]:
    title = raw["title"]
    snippet = raw.get("snippet", "")
    url = raw["url"]
    source = raw.get("source") or "Scholarship Feed"
    published_at = parse_rfc2822_to_iso(raw.get("pubDate"), now_iso)
    deadline, ttl_expires = extract_exact_deadline(
        url=url,
        text=f"{title} {snippet}",
        published_iso=published_at,
        fetch_target_page=fetch_target_page,
    )
    item: dict[str, Any] = {
        "id": make_stable_id("schol", title, url),
        "name": title,
        "provider": source,
        "amount": extract_reward_or_package(f"{title} {snippet}", "Check official portal"),
        "branches": [branch] if branch else ["ALL"],
        "states": ["ALL"],
        "categories": ["ANY"],
        "maxIncome": 800000,
        "courses": ["UG", "PG", "Diploma"],
        "minMarks": 55,
        "gender": "ANY",
        "deadline": deadline,
        "documents": ["College ID", "Income Certificate", "Bonafide", "Previous Academic Marksheet"],
        "applyUrl": url,
        "description": build_summary(title, snippet, source, "scholarship"),
        "publishedAt": published_at,
        "sample": False,
    }
    if ttl_expires:
        item["ttlExpiresAt"] = ttl_expires
    return tag_urgency(item)


def normalize_course_item(raw: dict[str, str], cfg: dict[str, str], now_iso: str) -> dict[str, Any]:
    title = raw["title"]
    snippet = raw.get("snippet", "")
    url = raw["url"]
    source = raw.get("source") or cfg["platform"]
    combined = f"{title} {snippet}".lower()

    platform = cfg["platform"]
    for known in ("NPTEL", "SWAYAM", "Coursera", "freeCodeCamp", "MIT", "CS50"):
        if known.lower() in combined:
            platform = "NPTEL / SWAYAM" if known in ("NPTEL", "SWAYAM") else known
            break

    return {
        "id": make_stable_id("course", title, url),
        "title": title,
        "platform": platform,
        "provider": source,
        "categoryId": cfg["categoryId"],
        "difficulty": "Intermediate" if "advanced" not in combined else "Advanced",
        "duration": "Self-paced / 4–12 weeks",
        "certificateType": "Free Learning / Audit",
        "certificateFree": "freecodecamp" in combined or "cs50" in combined,
        "cost": "100% Free",
        "skills": [platform, "Self-Paced Learning"],
        "summary": build_summary(title, snippet, source, "course"),
        "fullDetails": snippet or title,
        "applyUrl": url,
        "tags": [platform, "Free Course"],
        "publishedAt": parse_rfc2822_to_iso(raw.get("pubDate"), now_iso),
    }


def dedupe_and_prune_expired(
    items: list[dict[str, Any]],
    title_key: str = "title",
    url_key: str = "applyUrl",
    max_items: int = 36,
    reference_dt: datetime | None = None,
) -> list[dict[str, Any]]:
    """Deduplicates by normalized title/URL, drops expired items, and tags urgency."""
    seen_titles: set[str] = set()
    seen_urls: set[str] = set()
    result: list[dict[str, Any]] = []

    sorted_items = sorted(items, key=lambda x: str(x.get("publishedAt") or ""), reverse=True)
    for item in sorted_items:
        if is_item_expired(item, reference_dt=reference_dt):
            continue
        raw_title = str(item.get(title_key) or "")
        raw_url = str(item.get(url_key) or "")
        norm_title = re.sub(r"[^a-z0-9]+", " ", raw_title.lower()).strip()
        norm_url = raw_url.strip().lower()
        if not norm_title or norm_title in seen_titles or (norm_url and norm_url in seen_urls):
            continue
        seen_titles.add(norm_title)
        if norm_url:
            seen_urls.add(norm_url)
        result.append(tag_urgency(item, reference_dt=reference_dt))
        if len(result) >= max_items:
            break
    return result


def dedupe_and_limit_events(
    events: list[dict[str, Any]],
    max_per_category: int = 8,
    reference_dt: datetime | None = None,
) -> list[dict[str, Any]]:
    """Deduplicates challenges/vacancies, drops expired items, caps per category."""
    seen_titles: set[str] = set()
    seen_urls: set[str] = set()
    counts: dict[str, int] = {}
    unique: list[dict[str, Any]] = []

    sorted_events = sorted(events, key=lambda item: item.get("publishedAt", ""), reverse=True)
    for item in sorted_events:
        if is_item_expired(item, reference_dt=reference_dt):
            continue
        norm_title = re.sub(r"[^a-z0-9]+", " ", item["title"].lower()).strip()
        norm_url = item["applyUrl"].strip().lower()
        cat_id = item["categoryId"]

        if not norm_title or norm_title in seen_titles or norm_url in seen_urls:
            continue
        if counts.get(cat_id, 0) >= max_per_category:
            continue

        seen_titles.add(norm_title)
        seen_urls.add(norm_url)
        counts[cat_id] = counts.get(cat_id, 0) + 1
        unique.append(tag_urgency(item, reference_dt=reference_dt))

    return unique


def run_search_query(query: str, max_results: int = 5) -> list[dict[str, str]]:
    """Executes zero-key Google News RSS search."""
    return fetch_google_news_rss(query, max_results=max_results)


def build_all_feeds(
    max_results_per_query: int = 4,
    max_per_category: int = 8,
    fetch_target_pages: bool = False,
    reference_dt: datetime | None = None,
) -> dict[str, Any]:
    """Queries free RSS feeds across Challenges/Vacancies, Scholarships, and Free Courses."""
    ref = reference_dt or datetime.now(timezone.utc)
    now_iso = ref.strftime("%Y-%m-%dT%H:%M:%SZ")

    raw_challenges: list[dict[str, Any]] = []
    raw_scholarships: list[dict[str, Any]] = []
    raw_courses: list[dict[str, Any]] = []

    def _run_chal(cfg: dict[str, str]) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        try:
            for row in run_search_query(cfg["query"], max_results_per_query):
                if is_relevant_opportunity(row["title"], row.get("snippet", "")):
                    out.append(normalize_raw_item(row, cfg, now_iso, fetch_target_page=fetch_target_pages))
        except (HTTPError, URLError, ET.ParseError, TimeoutError, ValueError) as exc:
            logger.warning("Challenge query failed (%s): %s", cfg["subcategory"], exc)
        return out

    def _run_schol(cfg: dict[str, str]) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        try:
            for row in run_search_query(cfg["query"], max_results_per_query):
                if is_relevant_opportunity(row["title"], row.get("snippet", "")):
                    out.append(normalize_scholarship_item(row, cfg["branch"], now_iso, fetch_target_page=fetch_target_pages))
        except (HTTPError, URLError, ET.ParseError, TimeoutError, ValueError) as exc:
            logger.warning("Scholarship query failed: %s", exc)
        return out

    def _run_course(cfg: dict[str, str]) -> list[dict[str, Any]]:
        out: list[dict[str, Any]] = []
        try:
            for row in run_search_query(cfg["query"], max_results_per_query):
                out.append(normalize_course_item(row, cfg, now_iso))
        except (HTTPError, URLError, ET.ParseError, TimeoutError, ValueError) as exc:
            logger.warning("Course query failed: %s", exc)
        return out

    with ThreadPoolExecutor(max_workers=4) as executor:
        chal_futs = [executor.submit(_run_chal, c) for c in CHALLENGE_QUERIES]
        schol_futs = [executor.submit(_run_schol, s) for s in SCHOLARSHIP_QUERIES]
        course_futs = [executor.submit(_run_course, cr) for cr in COURSE_QUERIES]

        for fut in as_completed(chal_futs):
            raw_challenges.extend(fut.result())
        for fut in as_completed(schol_futs):
            raw_scholarships.extend(fut.result())
        for fut in as_completed(course_futs):
            raw_courses.extend(fut.result())

    challenges = dedupe_and_limit_events(raw_challenges, max_per_category=max_per_category, reference_dt=ref)
    scholarships = dedupe_and_prune_expired(raw_scholarships, title_key="name", max_items=24, reference_dt=ref)
    courses = dedupe_and_prune_expired(raw_courses, title_key="title", max_items=20, reference_dt=ref)

    return {
        "challengesPayload": {
            "lastUpdated": now_iso,
            "categories": CATEGORIES,
            "events": challenges,
        },
        "scholarshipsPayload": scholarships,
        "coursesPayload": {
            "lastUpdated": now_iso,
            "courses": courses,
        },
    }


def upload_json_to_s3(payload: Any, bucket: str, key: str, cache_control: str) -> None:
    import boto3

    s3 = boto3.client("s3")
    s3.put_object(
        Bucket=bucket,
        Key=key,
        Body=json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8"),
        ContentType="application/json; charset=utf-8",
        CacheControl=cache_control,
    )


def publish_sns_deadline_digest(
    challenges: list[dict[str, Any]],
    scholarships: list[dict[str, Any]],
    topic_arn: str,
    reference_dt: datetime | None = None,
) -> bool:
    """Publishes a single daily email digest to Amazon SNS if items are 0-3 days away."""
    if not topic_arn:
        return False

    urgent_lines: list[str] = []
    for item in [*scholarships, *challenges]:
        days_left = get_days_until(str(item.get("deadline") or ""), reference_dt)
        if days_left is not None and 0 <= days_left <= SNS_ALERT_WINDOW_DAYS:
            title = item.get("name") or item.get("title")
            urgent_lines.append(
                f"- {title} ({days_left}d left · {item.get('deadline')}) — {item.get('applyUrl')}"
            )

    if not urgent_lines:
        return False

    import boto3

    sns = boto3.client("sns")
    body = (
        "collect-life Daily Deadline Digest (<= 3 days remaining):\n\n"
        + "\n".join(urgent_lines[:15])
        + "\n\nOpen your collect-life dashboard to export .ics reminders."
    )
    sns.publish(
        TopicArn=topic_arn,
        Subject=f"collect-life: {len(urgent_lines)} opportunity deadline(s) within 3 days",
        Message=body,
    )
    return True


def lambda_handler(event: dict[str, Any] | None = None, context: Any = None) -> dict[str, Any]:
    """AWS Lambda entrypoint triggered daily by Amazon EventBridge."""
    event = event or {}
    bucket = os.environ.get("S3_BUCKET", DEFAULT_S3_BUCKET).strip()
    cache_control = os.environ.get("CACHE_CONTROL", DEFAULT_CACHE_CONTROL).strip()
    max_per_query = int(os.environ.get("MAX_RESULTS_PER_QUERY", "4"))
    max_per_category = int(os.environ.get("MAX_EVENTS_PER_CATEGORY", "8"))
    fetch_pages = os.environ.get("FETCH_TARGET_PAGES", "false").strip().lower() == "true"
    sns_topic_arn = os.environ.get("SNS_TOPIC_ARN", "").strip()
    dry_run = bool(event.get("dryRun")) or os.environ.get("DRY_RUN", "false").strip().lower() == "true"

    feeds = build_all_feeds(
        max_results_per_query=max_per_query,
        max_per_category=max_per_category,
        fetch_target_pages=fetch_pages,
    )

    challenges_payload = feeds["challengesPayload"]
    scholarships_payload = feeds["scholarshipsPayload"]
    courses_payload = feeds["coursesPayload"]

    uploaded_keys: list[str] = []
    if not dry_run:
        if challenges_payload["events"]:
            upload_json_to_s3(challenges_payload, bucket, os.environ.get("S3_KEY", CHALLENGES_S3_KEY), cache_control)
            uploaded_keys.append(os.environ.get("S3_KEY", CHALLENGES_S3_KEY))
        if scholarships_payload:
            upload_json_to_s3(scholarships_payload, bucket, SCHOLARSHIPS_S3_KEY, cache_control)
            uploaded_keys.append(SCHOLARSHIPS_S3_KEY)
        if courses_payload["courses"]:
            upload_json_to_s3(courses_payload, bucket, COURSES_S3_KEY, cache_control)
            uploaded_keys.append(COURSES_S3_KEY)

    sns_sent = False
    if not dry_run and sns_topic_arn:
        sns_sent = publish_sns_deadline_digest(
            challenges_payload["events"],
            scholarships_payload,
            topic_arn=sns_topic_arn,
        )

    return {
        "statusCode": 200,
        "uploaded": not dry_run and len(uploaded_keys) > 0,
        "uploadedKeys": uploaded_keys,
        "lastUpdated": challenges_payload["lastUpdated"],
        "eventCount": len(challenges_payload["events"]),
        "scholarshipCount": len(scholarships_payload),
        "courseCount": len(courses_payload["courses"]),
        "snsDigestSent": sns_sent,
    }


def _main() -> None:
    parser = argparse.ArgumentParser(description="Run $0 collect-life updater locally.")
    parser.add_argument("--dry-run", action="store_true", help="Fetch & normalize without uploading to S3.")
    args = parser.parse_args()
    result = lambda_handler({"dryRun": args.dry_run})
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    _main()
