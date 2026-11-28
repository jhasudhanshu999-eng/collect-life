# Roadmap — Scholarship Finder (`collect-life`)

Techfest IIT Bombay x AWS "Campus to Cloud" hackathon build plan.
Build screens **in order**, verifying each screen works before moving to the next.

---

## Step 1: Profile Form + Pure Matcher + Seed Data — COMPLETED
- [x] Minimal Vite + React setup (`package.json`, `vite.config.js`, `index.html`, `src/main.jsx`)
- [x] Seed data with 10 `"sample": true` schemes in `src/data/scholarships.json`
- [x] Pure Lambda-ready matcher in `src/logic/matcher.js` (`matchScholarships`, `getAlmostEligibleScholarships`, `getDaysLeft`, `isExpired`, `sortByNearestDeadline`)
- [x] API boundary in `src/services/api.js` (`fetchScholarships`)
- [x] Screen 1 profile form in `src/components/ProfileForm.jsx` (all 28 States + 8 UTs, validation, mobile-friendly plain CSS)
- [x] Temporary Step 1 preview in `src/App.jsx` + verified `vite build` & Node matcher assertions

---

## Step 2: Results List Screen — NEXT
**Goal:** Replace the temporary Step 1 preview in `src/App.jsx` with dedicated, clean results components.

- [ ] Create `src/components/ScholarshipCard.jsx`:
  - Show scholarship `name` and `provider`
  - Show a concise **"Why you match"** summary line (from `reasons`)
  - Show `deadline` with a **"days left"** badge (highlight **red** when `< 15` days left)
  - Include a **"View details"** button (`onSelect(scholarship)`)
- [ ] Create `src/components/ScholarshipList.jsx`:
  - Hide expired scholarships (`isExpired`) and sort remaining matches by nearest deadline (`sortByNearestDeadline`)
  - Display total matched count (e.g., `"3 scholarships found"`)
  - Show a friendly empty state when 0 scholarships match (with an option to edit profile)
  - Render a secondary **"Almost Eligible (Missed by 1 Rule)"** section showing `failedReason`
- [ ] Update `src/App.jsx` and `src/App.css`:
  - Replace Step 1 preview with `<ScholarshipList />`
  - Verify Step 2 with `npm run build` and browser testing (urgent red badge, expired hiding, sorting, empty state)

---

## Step 3: Details View + Documents Checklist — PENDING
**Goal:** Let students inspect full eligibility, check off required documents, and launch the application link.

- [ ] Create `src/components/ScholarshipDetails.jsx`:
  - Full scheme description and complete eligibility summary (states, categories, max income, courses, min marks, gender) + match `reasons`
  - Interactive **Documents Checklist** with tickable checkboxes (state kept in React state, e.g., per-scholarship checked map in `App.jsx` so ticks stay while browsing during the session without `localStorage`)
  - **Apply Now** link opening `applyUrl` in a new tab (`target="_blank" rel="noopener noreferrer"`)
  - **Back** button returning to the results list without losing the entered profile
- [ ] Update `src/App.jsx` and `src/App.css`:
  - Add clean view navigation (`profile` / `results` / `details` or selected scholarship state)
  - Verify full end-to-end flow: Profile -> Results -> Details -> Tick Documents -> Back -> Edit Profile

---

## Step 4: Replace Sample Data with Verified Schemes — PENDING
- [ ] Replace `"sample": true` entries in `src/data/scholarships.json` with verified scholarships from official Indian portals (National Scholarship Portal, MahaDBT, state portals)
- [ ] Remove/update the demo notice banner in `src/App.jsx` once verified data is loaded
- [ ] Re-verify deadlines, eligibility thresholds, document lists, and official `applyUrl` links

---

## Step 5: AWS Campus to Cloud Deployment — PENDING
- [ ] **Backend (AWS Lambda + API Gateway):**
  - Package `src/logic/matcher.js` + scholarship dataset/DynamoDB table inside an AWS Lambda handler
  - Expose REST/HTTP endpoints via Amazon API Gateway (`GET /scholarships`, `POST /match`)
  - Update `src/services/api.js` to call API Gateway via `fetch()` (no component changes needed)
- [ ] **Frontend (Amazon S3 + CloudFront):**
  - Run `npm run build` to produce `dist/`
  - Host static assets in an S3 bucket behind CloudFront
- [ ] **Future Enhancements (Post-Hackathon):**
  - Amazon Cognito login so students can save profiles & document progress in DynamoDB
  - Email/SMS deadline reminders (Amazon SNS / EventBridge)
