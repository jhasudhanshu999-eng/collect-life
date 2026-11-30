# Project Memory — `collect-life` ($0 AWS Free-Tier Architecture)

---

## 1. Project Identity & Goal
- **App Name:** `collect-life` — Student Credentials, Scholarships, Hackathons, Vacancies, Free Courses & Reminders Hub (`jhasudhanshu999-eng/collect-life`)
- **Strict $0 Cost Rule:** Amazon S3, Amazon CloudFront, Amazon Cognito (Email only, no SMS), Amazon DynamoDB (`collect_life_users`, 5 RCU / 5 WCU), AWS Lambda + Function URLs, Amazon EventBridge, and Amazon SNS (Email only). **FORBIDDEN:** Amazon Bedrock, EC2, RDS, NAT Gateways, SMS, OpenSearch, paid search keys.
- **Core Flow:**
  1. **Window 1 — Sign In / Sign Up:** Amazon Cognito SPA client + zero-config `localStorage` demo fallback.
  2. **Window 2 — Mandatory Credential Onboarding (NOT in sidebar nav):** Captures Full Name, `@handle`, College, Degree/Branch, Year/Semester, CGPA/Score, Family Income Bracket, Skills, Career Goals, and Document Readiness Checklist (*College ID, Income Certificate, Bonafide, Resume, Portfolio*).
  3. **Window 3 — Dashboard & Full Workspace (`max-w-[1440px]`):** Collapsible sidebar (`Dashboard`, `Scholarships`, `Job Vacancies`, `Events & Contests`, `Free Courses`, `My Saves`, `To-Do & Reminders`, `Account & Profile`), sticky topbar (`Cmd/Ctrl+K` quick command search, `Last Auto-Updated` pulse, Dual-Mode Light/Dark toggle, `AI Guide` `Cmd/Ctrl+J`, avatar), Layered Spotlight Stack, Bento Hub, Right Slide-Over `DetailsDrawer`, Instagram-style Profile with `@media print` Resume PDF export.

---

## 2. Architecture & Key Files
- **Pure Engines:** `src/logic/matcher.js`, `src/logic/challengesFilter.js`, `src/utils/recommender.js`, `src/utils/chatTracker.js`, `src/utils/icsExport.js`, `src/utils/storage.js`
- **Services & Config:** `src/services/api.js`, `src/services/awsAuth.js`, `src/config/challengeCategories.js`
- **Seeded Public Feeds & PWA:** `public/data/challenges.json`, `public/data/scholarships.json`, `public/data/courses.json`, `public/manifest.json`, `public/sw.js`, `public/icon.svg`
- **AWS Serverless (`aws/`):**
  - `aws/lambda_updater.py` (Python 3.14 stdlib + `boto3`: free RSS feeds, 3-step deadline extraction, 14-day TTL auto-expiry, S3 `data/*.json` upload, optional SNS email-only digest)
  - `aws/lambda_user_profile.py` (Python 3.14 DynamoDB profile, pipeline, todos, chat & ranking Lambda Function URL)
  - `aws/FREE_TIER_SETUP.md` & `aws/DEPLOYMENT.md`
- **CI/CD:** `.github/workflows/deploy.yml`
- **Tests:** `tests/challenges.test.js`, `tests/recommender.test.js`, `aws/test_lambda_updater.py`, `aws/test_lambda_challenges_updater.py`, `aws/test_lambda_user_profile.py`
