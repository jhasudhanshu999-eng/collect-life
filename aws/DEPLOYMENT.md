# AWS Daily Feed Updater — Deployment Guide (`aws/lambda_updater.py`)

This guide deploys the daily **$0 AWS Lambda** pipeline that searches free public RSS feeds, runs 3-step exact deadline extraction, drops expired opportunities, and writes `data/challenges.json`, `data/scholarships.json`, and `data/courses.json` to `s3://collect-life/`.

- **Runtime:** Python 3.14 (standard library + `boto3` only — zero pip packages)
- **Strict $0 Rule:** Zero Amazon Bedrock, zero paid search keys (no Tavily/Exa/Firecrawl), zero SMS
- **Cache Behavior:** Uploads with `Cache-Control: max-age=300` for automatic CloudFront refresh every 5 minutes

---

## Step 1: Upload Initial Seed Data to S3

Run `npm run build` and sync `dist/data/` to `s3://collect-life/data/` (or push to `main` via `.github/workflows/deploy.yml`). Ensure `Content-Type: application/json; charset=utf-8` and `Cache-Control: max-age=300`.

---

## Step 2: Create Scoped IAM Role (`collect-life-updater-role`)

Attach `AWSLambdaBasicExecutionRole` plus this scoped inline policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowWriteDataFeedsToCollectLifeS3",
      "Effect": "Allow",
      "Action": ["s3:PutObject"],
      "Resource": "arn:aws:s3:::collect-life/data/*"
    },
    {
      "Sid": "OptionalEmailOnlySnsDigest",
      "Effect": "Allow",
      "Action": ["sns:Publish"],
      "Resource": "arn:aws:sns:*:*:collect-life-deadline-alerts"
    }
  ]
}
```

---

## Step 3: Deploy `aws/lambda_updater.py`

1. Open **AWS Lambda Console → Create function**:
   - **Function name:** `collect-life-daily-updater`
   - **Runtime:** `Python 3.14`
   - **Execution role:** `collect-life-updater-role`
2. Paste `aws/lambda_updater.py` into `lambda_function.py` and click **Deploy**.
3. Set **Timeout** to `30 sec` and **Memory** to `256 MB`.
4. Optional **Environment variables**:
   - `S3_BUCKET`: `collect-life`
   - `CACHE_CONTROL`: `max-age=300`
   - `FETCH_TARGET_PAGES`: `true` *(enables Step 1 `<script type="application/ld+json">` scraping)*
   - `SNS_TOPIC_ARN`: `<your email-only SNS topic ARN>` *(optional)*
5. Test with `{"dryRun": true}`, then `{}` to verify `uploadedKeys` includes `data/challenges.json`, `data/scholarships.json`, and `data/courses.json`.

---

## Step 4: Schedule Daily Run via Amazon EventBridge

1. Open **Amazon EventBridge → Scheduler → Create schedule**.
2. **Schedule name:** `collect-life-daily-refresh`
3. **Schedule type:** Rate-based → `1 days` (`rate(1 day)`), flexible window `15 minutes`.
4. **Target:** AWS Lambda → `collect-life-daily-updater` with payload `{}`.
