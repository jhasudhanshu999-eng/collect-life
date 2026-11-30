"""
AWS Lambda Backend for collect-life User Profiles, To-Dos, Chat Tracking & Recommendations.
Python 3.14, zero third-party pip packages (stdlib + boto3 only), $0 AWS Free Tier.

Exposes via Lambda Function URL (free vs API Gateway):
  - GET /health
  - GET /profile
  - PUT /profile
  - POST /chat
  - DELETE /chat
  - POST /recommend
"""

from __future__ import annotations

from datetime import datetime, timezone
import json
import logging
import os
import re
from typing import Any

logger = logging.getLogger(__name__)
if not logger.handlers:
    logging.basicConfig(level=os.environ.get("LOG_LEVEL", "INFO"))

TABLE_NAME = os.environ.get("DYNAMODB_TABLE", "collect_life_users")
COGNITO_CLIENT_ID = os.environ.get("COGNITO_CLIENT_ID", "").strip()
ALLOWED_ORIGIN = os.environ.get("ALLOWED_ORIGIN", "*").strip()

INTEREST_RULES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(cloud|aws|serverless|lambda|devops|docker)\b", re.I), "Cloud & AWS"),
    (re.compile(r"\b(ai|ml|machine learning|llm|genai|data science)\b", re.I), "AI & ML"),
    (re.compile(r"\b(react|frontend|full[- ]?stack|web dev|javascript|node|html|css)\b", re.I), "Full-Stack Web"),
    (re.compile(r"\b(dsa|competitive|algorithms|icpc|codeforces|coding contest|cs50)\b", re.I), "Competitive Coding"),
    (re.compile(r"\b(python)\b", re.I), "Python"),
    (re.compile(r"\b(hackathon|sih|buildathon|coding)\b", re.I), "Hackathons"),
    (re.compile(r"\b(ui/?ux|figma|product design|design system|typography)\b", re.I), "UI/UX Design"),
    (re.compile(r"\b(illustration|drawing|sketch|painting|fine art|art)\b", re.I), "Drawing & Illustration"),
    (re.compile(r"\b(robotics|autonomous|drone|ros|mechatronics)\b", re.I), "Robotics"),
    (re.compile(r"\b(iot|embedded|firmware|stm32|esp32|microcontroller)\b", re.I), "Embedded & IoT"),
    (re.compile(r"\b(vlsi|semiconductor|verilog|fpga|ece)\b", re.I), "VLSI & Silicon"),
    (re.compile(r"\b(ev|electric|mechanical|civil|cad|core|get)\b", re.I), "Core Engineering"),
    (re.compile(r"\b(case study|consulting|strategy|management)\b", re.I), "Case Study & Strategy"),
    (re.compile(r"\b(pitch|startup|founder|entrepreneur|venture)\b", re.I), "Startup Pitch"),
    (re.compile(r"\b(analyst|analytics|sql|excel|finance|valuation|product operations|business)\b", re.I), "Business Analytics"),
]

NEED_RULES: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\b(paid|stipend|salary|ctc)\b", re.I), "Paid Stipend / CTC"),
    (re.compile(r"\b(remote|online|work from home|wfh)\b", re.I), "Remote / Online"),
    (re.compile(r"\b(scholarships?|tuition|financial aid|fee waiver|grants?)\b", re.I), "Financial Aid / Scholarships"),
    (re.compile(r"\b(interns?|internships?|trainees?)\b", re.I), "Internships"),
    (re.compile(r"\b(freshers?|full[- ]?time|jobs?|vacanc(?:y|ies)|hiring|placements?)\b", re.I), "Full-Time / Fresher Roles"),
    (re.compile(r"\b(free courses?|nptel|swayam|coursera|freecodecamp|mit ocw|cs50|learn|certificate)\b", re.I), "Free Skill Courses"),
]

SKILL_GAP_RE = re.compile(
    r"(?:learn|improve|master|study|practice|brush up on|course on|courses for|weak in)\s+([a-zA-Z0-9+.#/\- ]{2,28})",
    re.I,
)


def _cors_headers() -> dict[str, str]:
    return {
        "Content-Type": "application/json; charset=utf-8",
        "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
        "Access-Control-Allow-Headers": "Authorization,Content-Type",
        "Access-Control-Allow-Methods": "GET,PUT,POST,DELETE,OPTIONS",
    }


def _response(status: int, body: dict[str, Any]) -> dict[str, Any]:
    return {
        "statusCode": status,
        "headers": _cors_headers(),
        "body": json.dumps(body, ensure_ascii=False, default=str),
    }


def extract_chat_signals(message: str, current_chat_state: dict[str, Any] | None = None) -> dict[str, Any]:
    """Mirrors src/utils/chatTracker.js in pure Python 3.14."""
    current = current_chat_state or {}
    prev_interests = list(current.get("trackedInterests") or [])
    prev_needs = list(current.get("currentNeeds") or [])
    prev_gaps = list(current.get("skillGaps") or [])

    new_tags = [tag for pattern, tag in INTEREST_RULES if pattern.search(message)]
    new_needs = [need for pattern, need in NEED_RULES if pattern.search(message)]
    new_gaps: list[str] = []
    gap_match = SKILL_GAP_RE.search(message)
    if gap_match:
        cleaned = re.sub(r"\b(from|on|in|for|with|free|nptel|coursera|closing|soon)\b.*$", "", gap_match.group(1), flags=re.I).strip()
        if len(cleaned) >= 2:
            new_gaps.append(cleaned)

    preferred_kind = current.get("preferredKind", "")
    if re.search(r"\b(courses?|nptel|swayam|coursera|freecodecamp|mit ocw|cs50|learn|skill gap|certificate)\b", message, re.I):
        preferred_kind = "course"
    elif re.search(r"\b(scholarships?|tuition|fee|income|financial aid|grants?)\b", message, re.I):
        preferred_kind = "scholarship"
    elif re.search(r"\b(interns?|internships?|jobs?|vacanc(?:y|ies)|hiring|trainees?|ctc|placements?)\b", message, re.I):
        preferred_kind = "vacancy"
    elif re.search(r"\b(hackathons?|contests?|competitions?|challenges?|pitch(?:es)?|case stud(?:y|ies)|drawing)\b", message, re.I):
        preferred_kind = "competition"

    urgency_focus = bool(
        re.search(r"\b(this month|this week|urgent|closing soon|soon|deadline|immediate|fast)\b", message, re.I)
        or current.get("urgencyFocus")
    )

    return {
        "trackedInterests": list(dict.fromkeys([*new_tags, *prev_interests]))[:10],
        "currentNeeds": list(dict.fromkeys([*new_needs, *prev_needs]))[:8],
        "skillGaps": list(dict.fromkeys([*new_gaps, *prev_gaps]))[:6],
        "preferredKind": preferred_kind,
        "urgencyFocus": urgency_focus,
    }


def score_opportunity(item: dict[str, Any], user_record: dict[str, Any]) -> dict[str, Any]:
    """Deterministic Python mirror of src/utils/recommender.js for backend ranking."""
    profile = user_record.get("profile") or {}
    chat_state = user_record.get("chatState") or {}
    interaction = user_record.get("interaction") or {}

    dismissed = set(interaction.get("dismissedIds") or [])
    searchable = " ".join(
        str(x)
        for x in [
            item.get("title"),
            item.get("name"),
            item.get("organizer"),
            item.get("provider"),
            item.get("platform"),
            item.get("categoryId"),
            item.get("subcategory"),
            item.get("summary"),
            item.get("description"),
            " ".join(item.get("skills") or []),
            " ".join(item.get("tags") or []),
        ]
        if x
    ).lower()

    score = 36
    reason = "Recommended for your student profile"

    field = str(profile.get("field") or "").lower()
    if field and item.get("categoryId") == field:
        score += 26
        reason = f"Aligned with your {field.replace('-', ' ').title()} track"

    skills = [str(s).lower() for s in (profile.get("skills") or []) if s]
    matched_skills = [s for s in skills if s in searchable]
    if matched_skills:
        score += min(18, len(matched_skills) * 7)
        reason = f"Matches your {matched_skills[0].title()} skill"

    interests = [str(i).lower() for i in [*(chat_state.get("trackedInterests") or []), *(chat_state.get("skillGaps") or [])] if i]
    matched_interests = [i for i in interests if i in searchable]
    if matched_interests:
        score += min(26, 12 + len(matched_interests) * 7)
        reason = f"Boosted from your chat interest in {matched_interests[0].title()}"

    if chat_state.get("preferredKind") and item.get("kind") == chat_state.get("preferredKind"):
        score += 10

    if item.get("id") in dismissed:
        score -= 45

    return {
        **item,
        "matchScore": max(10, min(99, score)),
        "matchReason": reason,
    }


def verify_user_id_from_headers(headers: dict[str, str]) -> str | None:
    """Verifies Cognito AccessToken via boto3 cognito-idp:get_user (zero external JWT libs)."""
    norm_headers = {str(k).lower(): v for k, v in (headers or {}).items()}
    auth_header = str(norm_headers.get("authorization") or "")
    token = auth_header.replace("Bearer ", "").replace("bearer ", "").strip()

    if COGNITO_CLIENT_ID and token:
        import boto3

        cognito = boto3.client("cognito-idp")
        user_info = cognito.get_user(AccessToken=token)
        for attr in user_info.get("UserAttributes", []):
            if attr.get("Name") == "sub":
                return attr.get("Value")
        return user_info.get("Username")

    if not COGNITO_CLIENT_ID:
        if token.startswith("local-token-"):
            return token.removeprefix("local-token-")
        return norm_headers.get("x-demo-user-id")

    return None


def _get_dynamo_table():
    import boto3

    dynamodb = boto3.resource("dynamodb")
    return dynamodb.Table(TABLE_NAME)


def lambda_handler(event: dict[str, Any], context: Any = None) -> dict[str, Any]:
    """AWS Lambda Function URL entrypoint."""
    req_ctx = event.get("requestContext") or {}
    http_info = req_ctx.get("http") or {}
    method = (http_info.get("method") or event.get("httpMethod") or "GET").upper()
    path = http_info.get("path") or event.get("rawPath") or "/"

    if method == "OPTIONS":
        return _response(204, {})

    if path.endswith("/health"):
        return _response(200, {"ok": True, "service": "collect-life-profile", "table": TABLE_NAME})

    if method == "GET" and path.endswith("/listings"):
        table = _get_dynamo_table()
        resp = table.get_item(Key={"userId": "GLOBAL_COMPANY_LISTINGS"})
        items = (resp.get("Item") or {}).get("listings") or []
        return _response(200, {"listings": items})

    try:
        user_id = verify_user_id_from_headers(event.get("headers") or {})
    except Exception as exc:
        logger.warning("Auth verification failed: %s", exc)
        return _response(401, {"error": "Invalid or expired Cognito access token"})

    if not user_id:
        return _response(401, {"error": "Missing user authorization"})

    body_raw = event.get("body") or "{}"
    try:
        body = json.loads(body_raw) if isinstance(body_raw, str) else body_raw
    except json.JSONDecodeError:
        return _response(400, {"error": "Invalid JSON body"})

    table = _get_dynamo_table()

    if method == "GET" and path.endswith("/profile"):
        resp = table.get_item(Key={"userId": user_id})
        return _response(200, {"user": resp.get("Item")})

    if method == "PUT" and path.endswith("/profile"):
        item = {
            **body,
            "userId": user_id,
            "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        table.put_item(Item=item)
        return _response(200, {"saved": True, "user": item})

    if method == "POST" and path.endswith("/chat"):
        message = str(body.get("message") or "").strip()
        if not message:
            return _response(400, {"error": "message is required"})

        resp = table.get_item(Key={"userId": user_id})
        existing = resp.get("Item") or {"userId": user_id, "chatState": {}, "profile": {}}
        next_chat = extract_chat_signals(message, existing.get("chatState"))

        existing["chatState"] = next_chat
        existing["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        table.put_item(Item=existing)
        return _response(200, {"chatState": next_chat, "user": existing})

    if method == "DELETE" and path.endswith("/chat"):
        resp = table.get_item(Key={"userId": user_id})
        existing = resp.get("Item") or {"userId": user_id}
        existing["chatState"] = {
            "trackedInterests": [],
            "currentNeeds": [],
            "skillGaps": [],
            "preferredKind": "",
            "urgencyFocus": False,
        }
        existing["updatedAt"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        table.put_item(Item=existing)
        return _response(200, {"reset": True, "chatState": existing["chatState"]})

    if method == "POST" and path.endswith("/recommend"):
        resp = table.get_item(Key={"userId": user_id})
        existing = resp.get("Item") or {"userId": user_id, "profile": body.get("profile", {}), "chatState": {}}
        items = body.get("items") or []
        scored = sorted(
            [score_opportunity(item, existing) for item in items],
            key=lambda x: x["matchScore"],
            reverse=True,
        )
        return _response(200, {"items": scored})

    if method == "POST" and path.endswith("/listings"):
        resp = table.get_item(Key={"userId": "GLOBAL_COMPANY_LISTINGS"})
        existing_list = list((resp.get("Item") or {}).get("listings") or [])
        listing_id = str(body.get("id") or f"cmp-{int(datetime.now(timezone.utc).timestamp())}")
        new_item = {**body, "id": listing_id}
        filtered = [item for item in existing_list if item.get("id") != listing_id]
        updated_list = [new_item, *filtered]
        table.put_item(
            Item={
                "userId": "GLOBAL_COMPANY_LISTINGS",
                "listings": updated_list,
                "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            }
        )
        return _response(200, {"saved": True, "listing": new_item, "listings": updated_list})

    if method == "DELETE" and "/listings/" in path:
        target_id = path.rsplit("/listings/", 1)[-1].strip()
        resp = table.get_item(Key={"userId": "GLOBAL_COMPANY_LISTINGS"})
        existing_list = list((resp.get("Item") or {}).get("listings") or [])
        updated_list = [item for item in existing_list if item.get("id") != target_id]
        table.put_item(
            Item={
                "userId": "GLOBAL_COMPANY_LISTINGS",
                "listings": updated_list,
                "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            }
        )
        return _response(200, {"deleted": target_id, "listings": updated_list})

    if method == "GET" and path.endswith("/dev/llm-config"):
        resp = table.get_item(Key={"userId": f"DEV_LLM_CONFIG#{user_id}"})
        return _response(200, {"config": (resp.get("Item") or {}).get("config")})

    if method == "PUT" and path.endswith("/dev/llm-config"):
        table.put_item(
            Item={
                "userId": f"DEV_LLM_CONFIG#{user_id}",
                "config": body,
                "updatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            }
        )
        return _response(200, {"saved": True, "config": body})

    return _response(404, {"error": f"Route not found: {method} {path}"})
