# $0 AWS Free-Tier Setup Guide (`collect-life`)

This guide configures the complete serverless backend for **collect-life** strictly within **AWS Always-Free / Free-Tier limits ($0.00/month)**.

> **Strict $0 Cost Guardrails (FORBIDDEN Services):**
> Never create Amazon Bedrock invocations, EC2 instances, RDS databases, NAT Gateways, Elastic IPs, OpenSearch domains, or SMS notifications. Everything below stays within permanent Always-Free / Free-Tier quotas.

| Service | Free-Tier Allowance | How `collect-life` Uses It |
| :--- | :--- | :--- |
| **Amazon Cognito** | **50,000 MAUs** Always Free | Email Sign Up / Sign In (`AuthWindow`) — *no SMS MFA* |
| **Amazon DynamoDB** | **25 GB + 25 RCU / 25 WCU** Always Free | Profiles, document readiness, favorites/saves, pipeline, To-Dos & chat state (`collect_life_users`) |
| **AWS Lambda + Function URL** | **1M requests/mo** Always Free | `lambda_user_profile.py` (profile/chat API) & `lambda_updater.py` (daily feed updater) |
| **Amazon EventBridge** | **Free** for scheduled Lambda invocations | Daily `rate(1 day)` trigger to refresh `data/*.json` |
| **Amazon SNS (Email only)** | **1,000 emails/mo** Always Free | Optional daily digest when deadlines are `<= 3` days away |
| **Amazon S3 + CloudFront** | **1 TB CloudFront transfer/mo** Always Free | Static PWA (`dist/`) + `data/challenges.json`, `data/scholarships.json`, `data/courses.json` |

---

## Step 1: Set a Free $1 AWS Billing Budget Alert (Do This First)

1. Open **AWS Billing and Cost Management Console → Budgets → Create budget**.
2. Choose **Use a template (simplified) → Zero spend budget** (or **Monthly cost budget** set to **`$1.00`**).
3. Enter your email address under alert recipients and click **Create budget**.

---

## Step 2: Create DynamoDB Table (`collect_life_users`)

1. Open **DynamoDB Console** (e.g., `ap-south-1` Mumbai) → **Create table**.
2. **Table name:** `collect_life_users`
3. **Partition key:** `userId` (`String`)
4. **Capacity mode:** **Customize settings → Provisioned**:
   - **Read capacity units:** `5`
   - **Write capacity units:** `5`
   - **Disable Auto Scaling** so provisioned units stay permanently inside the **25 RCU / 25 WCU Always-Free** tier.
5. Click **Create table**.

---

## Step 3: Create Amazon Cognito User Pool (50,000 MAUs Free)

1. Open **Amazon Cognito Console → Create user pool**.
2. **Sign-in options:** Check **Email** only.
3. **MFA:** Choose **No MFA** (**never enable SMS MFA**, as SMS carries per-message fees).
4. **Email delivery:** Choose **Send email with Cognito** (free up to 50 emails/day).
5. **App client:**
   - Type: **Public client** (`collect-life-spa`), **Don't generate a client secret**.
   - Auth flows: enable **`ALLOW_USER_PASSWORD_AUTH`** and **`ALLOW_REFRESH_TOKEN_AUTH`**.
6. Copy your **Region** and **App Client ID**.

---

## Step 4: Create Amazon SNS Email Topic (Optional 3-Day Alerts)

1. Open **Amazon SNS Console → Topics → Create topic**.
2. **Type:** `Standard` → **Name:** `collect-life-deadline-alerts`.
3. Click **Create subscription**:
   - **Protocol:** `Email` (**NEVER select SMS**).
   - **Endpoint:** Your email address, then click the confirmation link in your inbox.
4. Copy the **Topic ARN** for Step 6 (`SNS_TOPIC_ARN`).

---

## Step 5: Deploy Profile & Chat Lambda (`aws/lambda_user_profile.py`)

1. Create IAM role `collect-life-profile-lambda-role` with `AWSLambdaBasicExecutionRole` + inline DynamoDB policy (`dynamodb:GetItem`, `dynamodb:PutItem`, `dynamodb:UpdateItem` on `arn:aws:dynamodb:*:*:table/collect_life_users`).
2. Create **Lambda** (`collect-life-user-profile`, **Python 3.14**), paste `aws/lambda_user_profile.py`, and **Deploy**.
3. **Environment variables:**
   - `DYNAMODB_TABLE`: `collect_life_users`
   - `COGNITO_CLIENT_ID`: `<Cognito App Client ID>`
   - `ALLOWED_ORIGIN`: `https://<your-cloudfront-domain>`
4. **Function URL → Create function URL** (`Auth type: NONE`, CORS enabled for `GET,PUT,POST,DELETE,OPTIONS`) and copy the URL.

---

## Step 6: Deploy Daily Web Updater (`aws/lambda_updater.py`) + EventBridge

Follow [aws/DEPLOYMENT.md](./DEPLOYMENT.md) to deploy `aws/lambda_updater.py` (Python 3.14, zero pip packages):
- IAM policy: `s3:PutObject` on `arn:aws:s3:::collect-life/data/*` (plus `sns:Publish` on your email topic ARN if using SNS alerts)
- Timeout: `30 sec`, Memory: `256 MB`
- EventBridge Schedule: `rate(1 day)`

---

## Step 7: Build, S3 + CloudFront & GitHub Actions

1. Add repository secrets in GitHub (`Settings → Secrets and variables → Actions`) for `.github/workflows/deploy.yml`:
   - `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`
   - `CLOUDFRONT_DISTRIBUTION_ID`
   - `VITE_COGNITO_REGION`, `VITE_COGNITO_CLIENT_ID`, `VITE_PROFILE_API_URL`
2. Push to `main` — GitHub Actions runs all tests, builds `dist/`, syncs to `s3://collect-life/`, and invalidates CloudFront automatically.
