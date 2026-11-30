# All-India AISHE College Index Builder

1. Download the free Government of India AISHE institutions CSV from `https://dashboard.aishe.gov.in` or `https://aikosh.indiaai.gov.in` (`AISHE Code`, `Name`, `State`, `District`, `College Type`, `Affiliated University`).
2. Save the CSV file as `scripts/aishe_colleges.csv` (or pass `--input path/to/your.csv`).
3. Run `python scripts/build_colleges_index.py` — it generates `public/data/colleges/states.json` and per-state JSON shards under `public/data/colleges/by-state/<state-slug>.json` for $0 static S3 + CloudFront hosting.
