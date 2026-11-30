# Roadmap — `collect-life` ($0 AWS Free-Tier Platform)

---

## Phase 1: Auth, Mandatory Onboarding, Personalization, AI Guide & AWS Free-Tier Backend — COMPLETED
- [x] **Window 1 (Auth):** `src/components/AuthWindow.jsx` + `src/services/awsAuth.js` (Amazon Cognito SPA client + localStorage demo fallback)
- [x] **Window 2 (Mandatory Credential Onboarding):** `src/components/OnboardingWindow.jsx` (NOT in sidebar nav; redirects to Dashboard on completion)
- [x] **High-Craft App Shell & 3-Col UI:** 240px collapsible sidebar, sticky topbar with global search, `Last Auto-Updated` pulse, Dark/Light mode, `AI Guide (⌘J)` toggle, `OpportunityCard.jsx` (max 2 badges), Right Slide-Over `DetailsDrawer.jsx` (including Scholarship Documents Checklist)
- [x] **Smart Personalization & AI Chat Tracker:** `src/utils/recommender.js` + `src/utils/chatTracker.js` + `src/components/AiChatPanel.jsx` (live signal extraction & real-time feed re-ranking)
- [x] **Instagram-Style Profile & Settings:** `src/components/ProfileView.jsx` + `src/components/SettingsModal.jsx` (Saved/Credentials/Interests tabs, Edit Credentials, Theme, Reset Chat, Export JSON, Sign Out)
- [x] **Challenges & Vacancies Pipeline:** `data/challenges.json`, `aws/lambda_challenges_updater.py`, `aws/lambda_user_profile.py`, `aws/FREE_TIER_SETUP.md`, `aws/DEPLOYMENT.md`
- [x] **Automated Tests:** `npm.cmd test` + Python `unittest` suites

---

## Next Steps (Data & Cloud Launch)
- [ ] **Verified Scholarship Dataset:** Replace `"sample": true` entries in `src/data/scholarships.json` with verified official NSP / MahaDBT / state schemes
- [ ] **Deploy to $0 AWS Free Tier:** Follow `aws/FREE_TIER_SETUP.md` (Cognito, DynamoDB `collect_life_users` at 5 RCU/5 WCU, Lambda Function URL, EventBridge daily scraper, S3 + CloudFront `dist/`)
