"""
Backward-compatible wrapper delegating to $0 aws/lambda_updater.py.
Strict $0 Cost Rule: Zero Bedrock, zero Tavily/Exa/Firecrawl, zero pip dependencies.
"""

from __future__ import annotations

from typing import Any

from lambda_updater import (
    CATEGORIES,
    CHALLENGE_QUERIES as SEARCH_QUERIES,
    build_all_feeds,
    dedupe_and_limit_events,
    extract_deadline,
    is_relevant_opportunity,
    lambda_handler,
    normalize_raw_item,
    parse_google_rss_xml,
    run_search_query,
)


def build_challenges_payload(
    max_results_per_query: int = 4,
    max_per_category: int = 8,
) -> dict[str, Any]:
    return build_all_feeds(
        max_results_per_query=max_results_per_query,
        max_per_category=max_per_category,
    )["challengesPayload"]


__all__ = [
    "CATEGORIES",
    "SEARCH_QUERIES",
    "build_challenges_payload",
    "dedupe_and_limit_events",
    "extract_deadline",
    "is_relevant_opportunity",
    "lambda_handler",
    "normalize_raw_item",
    "parse_google_rss_xml",
    "run_search_query",
]
