"""
One-time AISHE directory preprocessor for collect-life (Python 3 stdlib ONLY).

Reads an official Government of India AISHE institutions CSV
(columns: AISHE Code, Name, State, District, College Type, Affiliated University)
and builds zero-bundle state-sharded JSON feeds for S3 + CloudFront:
  1. public/data/colleges/states.json
  2. public/data/colleges/by-state/<state-slug>.json  ([aisheCode, name, district, type])

When no CSV is provided (or scripts/aishe_colleges.csv is absent), falls back cleanly
to src/data/indiaColleges.json so the UI works immediately across all 28 States & 8 UTs.
"""

from __future__ import annotations

import argparse
import csv
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
from typing import Any

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SEED_JSON = REPO_ROOT / "src" / "data" / "indiaColleges.json"
DEFAULT_CSV_CANDIDATES = [
    REPO_ROOT / "scripts" / "aishe_colleges.csv",
    REPO_ROOT / "scripts" / "colleges.csv",
]
DEFAULT_OUT_DIR = REPO_ROOT / "public" / "data" / "colleges"

CANONICAL_STATES: list[tuple[str, str]] = [
    ("Andhra Pradesh", "State"),
    ("Arunachal Pradesh", "State"),
    ("Assam", "State"),
    ("Bihar", "State"),
    ("Chhattisgarh", "State"),
    ("Goa", "State"),
    ("Gujarat", "State"),
    ("Haryana", "State"),
    ("Himachal Pradesh", "State"),
    ("Jharkhand", "State"),
    ("Karnataka", "State"),
    ("Kerala", "State"),
    ("Madhya Pradesh", "State"),
    ("Maharashtra", "State"),
    ("Manipur", "State"),
    ("Meghalaya", "State"),
    ("Mizoram", "State"),
    ("Nagaland", "State"),
    ("Odisha", "State"),
    ("Punjab", "State"),
    ("Rajasthan", "State"),
    ("Sikkim", "State"),
    ("Tamil Nadu", "State"),
    ("Telangana", "State"),
    ("Tripura", "State"),
    ("Uttar Pradesh", "State"),
    ("Uttarakhand", "State"),
    ("West Bengal", "State"),
    ("Andaman and Nicobar Islands", "Union Territory"),
    ("Chandigarh", "Union Territory"),
    ("Dadra and Nagar Haveli and Daman and Diu", "Union Territory"),
    ("Delhi", "Union Territory"),
    ("Jammu and Kashmir", "Union Territory"),
    ("Ladakh", "Union Territory"),
    ("Lakshadweep", "Union Territory"),
    ("Puducherry", "Union Territory"),
]

STATE_ALIASES: dict[str, str] = {
    "nct of delhi": "Delhi",
    "new delhi": "Delhi",
    "delhi nct": "Delhi",
    "andaman & nicobar islands": "Andaman and Nicobar Islands",
    "andaman and nicobar": "Andaman and Nicobar Islands",
    "a & n islands": "Andaman and Nicobar Islands",
    "dadra & nagar haveli": "Dadra and Nagar Haveli and Daman and Diu",
    "daman & diu": "Dadra and Nagar Haveli and Daman and Diu",
    "daman and diu": "Dadra and Nagar Haveli and Daman and Diu",
    "dadra & nagar haveli and daman & diu": "Dadra and Nagar Haveli and Daman and Diu",
    "jammu & kashmir": "Jammu and Kashmir",
    "j & k": "Jammu and Kashmir",
    "orissa": "Odisha",
    "pondicherry": "Puducherry",
    "uttaranchal": "Uttarakhand",
    "telengana": "Telangana",
}

CANONICAL_LOOKUP: dict[str, tuple[str, str]] = {
    name.lower(): (name, kind) for name, kind in CANONICAL_STATES
}


def slugify_state(name: str) -> str:
    clean = re.sub(r"[^a-z0-9]+", "-", str(name or "").strip().lower())
    return clean.strip("-")


def normalize_state_name(raw_state: str) -> tuple[str, str]:
    cleaned = re.sub(r"\s+", " ", str(raw_state or "").strip())
    if not cleaned:
        return "", "State"
    lowered = cleaned.lower()
    if lowered in STATE_ALIASES:
        target = STATE_ALIASES[lowered]
        return CANONICAL_LOOKUP[target.lower()]
    if lowered in CANONICAL_LOOKUP:
        return CANONICAL_LOOKUP[lowered]
    return cleaned, "State"


def _pick_column(row: dict[str, Any], candidates: tuple[str, ...]) -> str:
    lowered = {str(k or "").strip().lower(): v for k, v in row.items()}
    for key in candidates:
        if key in lowered and str(lowered[key] or "").strip():
            return str(lowered[key]).strip()
    return ""


def _write_sharded_output(
    state_buckets: dict[str, dict[str, Any]],
    out_dir: Path,
    source_label: str,
) -> dict[str, Any]:
    by_state_dir = out_dir / "by-state"
    os.makedirs(by_state_dir, exist_ok=True)

    states_summary: list[dict[str, Any]] = []
    total_colleges = 0

    for state_name in sorted(state_buckets.keys()):
        bucket = state_buckets[state_name]
        slug = slugify_state(state_name)
        dedup_map: dict[str, list[str]] = {}
        districts_set: set[str] = set()

        for row in bucket["rows"]:
            code, name, district, ctype = row
            if not name:
                continue
            if district:
                districts_set.add(district)
            dedup_key = f"{code.lower()}|{name.lower()}|{district.lower()}"
            if dedup_key not in dedup_map:
                dedup_map[dedup_key] = [code, name, district, ctype]

        compact_rows = sorted(dedup_map.values(), key=lambda r: r[1].lower())
        districts = sorted(districts_set | set(bucket.get("seed_districts", [])), key=str.lower)

        shard_path = by_state_dir / f"{slug}.json"
        with shard_path.open("w", encoding="utf-8") as fh:
            json.dump(compact_rows, fh, ensure_ascii=False, separators=(",", ":"))

        count = len(compact_rows)
        total_colleges += count
        states_summary.append(
            {
                "name": state_name,
                "slug": slug,
                "type": bucket["type"],
                "count": count,
                "districts": districts,
            }
        )

    payload = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": source_label,
        "totalColleges": total_colleges,
        "states": states_summary,
    }
    states_path = out_dir / "states.json"
    with states_path.open("w", encoding="utf-8") as fh:
        json.dump(payload, fh, ensure_ascii=False, indent=2)

    return payload


def _init_buckets() -> dict[str, dict[str, Any]]:
    return {
        name: {"type": stype, "rows": [], "seed_districts": []}
        for name, stype in CANONICAL_STATES
    }


def build_index_from_csv(csv_path: Path, out_dir: Path = DEFAULT_OUT_DIR) -> dict[str, Any]:
    buckets = _init_buckets()
    encodings = ("utf-8-sig", "utf-8", "cp1252", "latin-1")
    last_err: Exception | None = None

    for enc in encodings:
        try:
            with csv_path.open("r", encoding=enc, newline="") as fh:
                reader = csv.DictReader(fh)
                for idx, row in enumerate(reader, start=1):
                    raw_state = _pick_column(
                        row, ("state", "state name", "state/ut", "st_name")
                    )
                    state_name, state_type = normalize_state_name(raw_state)
                    if not state_name:
                        continue

                    if state_name not in buckets:
                        buckets[state_name] = {
                            "type": state_type,
                            "rows": [],
                            "seed_districts": [],
                        }

                    name = re.sub(
                        r"\s+",
                        " ",
                        _pick_column(
                            row,
                            ("name", "college name", "institution name", "university name"),
                        ),
                    )
                    if not name:
                        continue

                    aishe_code = _pick_column(
                        row,
                        ("aishe code", "aishe_code", "aishe", "code", "institution code"),
                    ) or f"AISHE-{idx:05d}"
                    district = re.sub(
                        r"\s+",
                        " ",
                        _pick_column(row, ("district", "district name", "city", "location")),
                    )
                    ctype = re.sub(
                        r"\s+",
                        " ",
                        _pick_column(row, ("college type", "institution type", "type")),
                    ) or "College"

                    buckets[state_name]["rows"].append([aishe_code, name, district, ctype])
            return _write_sharded_output(buckets, out_dir, f"aishe-csv:{csv_path.name}")
        except UnicodeDecodeError as exc:
            last_err = exc
            buckets = _init_buckets()

    raise RuntimeError(f"Unable to decode CSV {csv_path}: {last_err}")


def build_index_from_seed(seed_path: Path = DEFAULT_SEED_JSON, out_dir: Path = DEFAULT_OUT_DIR) -> dict[str, Any]:
    buckets = _init_buckets()
    with seed_path.open("r", encoding="utf-8") as fh:
        seed = json.load(fh)

    for st_entry in seed.get("states", []):
        state_name, state_type = normalize_state_name(st_entry.get("name", ""))
        if not state_name:
            continue
        if state_name not in buckets:
            buckets[state_name] = {"type": state_type, "rows": [], "seed_districts": []}

        buckets[state_name]["seed_districts"] = list(st_entry.get("cities") or [])
        prefix = "".join(part[0] for part in state_name.split()[:2]).upper() or "IN"
        for idx, col in enumerate(st_entry.get("colleges") or [], start=1):
            name = str(col.get("name") or "").strip()
            district = str(col.get("city") or col.get("district") or "").strip()
            ctype = str(col.get("type") or "Institution").strip()
            code = str(col.get("aisheCode") or f"C-{prefix}{idx:03d}").strip()
            buckets[state_name]["rows"].append([code, name, district, ctype])

    return _write_sharded_output(buckets, out_dir, "seed-fallback")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build state-sharded All-India AISHE college JSON files for collect-life."
    )
    parser.add_argument(
        "--input",
        type=Path,
        default=None,
        help="Path to official AISHE CSV (columns: AISHE Code, Name, State, District, College Type, Affiliated University).",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=DEFAULT_OUT_DIR,
        help="Output directory (defaults to public/data/colleges).",
    )
    args = parser.parse_args()

    csv_source = args.input
    if csv_source is None:
        for candidate in DEFAULT_CSV_CANDIDATES:
            if candidate.exists():
                csv_source = candidate
                break

    if csv_source is not None and csv_source.exists():
        summary = build_index_from_csv(csv_source, args.out_dir)
    else:
        summary = build_index_from_seed(DEFAULT_SEED_JSON, args.out_dir)

    print(
        f"Generated {len(summary['states'])} state/UT shards ({summary['totalColleges']} institutions) "
        f"into {args.out_dir} [source={summary['source']}]."
    )


if __name__ == "__main__":
    main()
