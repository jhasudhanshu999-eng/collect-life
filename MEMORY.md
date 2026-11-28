# Project Memory — Scholarship Finder (`collect-life`)

> Read this file first when resuming development on a new laptop so architecture rules, progress, and environment notes stay consistent across devices.

---

## 1. Project Identity & Goal
- **App Name:** Scholarship Finder (repository: `jhasudhanshu999-eng/collect-life`)
- **Event:** Techfest IIT Bombay x AWS "Campus to Cloud" Hackathon (~2-day timeline: keep it simple, reliable, and easy to demo)
- **Problem Solved:** Indian students miss scholarships because schemes are scattered, eligibility rules are confusing, and deadlines slip by.
- **Core Flow:** Enter student profile once -> view only matching scholarships (with clear reasons), urgent deadline indicators, an interactive documents checklist, and an apply link.

---

## 2. Architecture & Hard Rules (Do Not Break)
1. **Pure matching logic for AWS Lambda reuse:**
   - `src/logic/matcher.js` MUST remain 100% pure JavaScript (no React, no DOM APIs, no `window`, no `localStorage`, no `fetch`).
   - It will be reused inside an AWS Lambda function behind API Gateway later.
2. **Single data-source swap point:**
   - Components must NOT import `src/data/scholarships.json` directly.
   - Always load scholarships through `fetchScholarships()` in `src/services/api.js` so switching from local JSON to an AWS API Gateway `fetch()` URL requires editing only `src/services/api.js`.
3. **No `localStorage` for important state:**
   - Keep profile, matched results, selected scholarship, and checklist state in React state (`useState`).
4. **No authentication yet:**
   - Do not add login/signup flows yet (Amazon Cognito comes in a later cloud phase).
5. **No extra heavy UI dependencies:**
   - Use plain CSS (`src/App.css`) with saffron/green/blue accents, good contrast, and mobile-first responsiveness.
   - Ask/verify before adding new npm packages.
6. **Student-friendly code style:**
   - Keep components small and clearly commented so every file is easy to explain during the hackathon demo.
7. **Seed data honesty:**
   - All 10 entries currently in `src/data/scholarships.json` are **placeholder sample schemes** marked `"sample": true` with `example.org` URLs. Never present them as verified official scholarship rules until replaced with verified NSP / state portal data.

---

## 3. Tech Stack & Current Versions (`package.json`)
- **Runtime / Bundler:** Vite `^8.4.0`, `@vitejs/plugin-react` `^6.3.0`
- **UI Library:** React `^19.3.1`, React DOM `^19.3.1`
- **Module Type:** `"type": "module"` (ESM)
- **Lockfile:** `package-lock.json` is committed so every laptop installs the exact same dependency tree.

---

## 4. Current File Map & Implemented Behavior (Step 1 Complete)

### `src/data/scholarships.json`
10 sample entries (`sample-01` through `sample-10`), all with `"sample": true` and schema:
```json
{
  "id": "string",
  "name": "string",
  "provider": "string",
  "states": ["ALL" | "State/UT Name"],
  "categories": ["ANY" | "General" | "OBC" | "SC" | "ST" | "EWS"],
  "maxIncome": 600000,
  "courses": ["School" | "UG" | "PG" | "Diploma" | "PhD"],
  "minMarks": 60,
  "gender": "ANY" | "Male" | "Female" | "Other",
  "deadline": "YYYY-MM-DD",
  "documents": ["string"],
  "applyUrl": "string",
  "description": "string",
  "sample": true
}
```
- `sample-01` (`2026-12-06`) and `sample-02` (`2026-12-10`) test urgent `< 15 days` deadlines relative to late Nov 2026.
- `sample-10` (`2026-10-15`) is intentionally expired to test expired-scholarship filtering.

### `src/logic/matcher.js`
Pure exports:
- `matchScholarships(profile, scholarships)` — returns scholarships passing ALL 6 conditions (`state`, `category`, `income <= maxIncome`, `course`, `marks >= minMarks`, `gender`), each with a `reasons[]` array.
- `getAlmostEligibleScholarships(profile, scholarships)` — returns scholarships failing **exactly 1** condition, with `failedCondition`, `failedReason`, and `reasons[]`.
- `evaluateEligibility(profile, scholarship)` — single source of truth returning `{ passedChecks, failedChecks }`.
- `getDaysLeft(deadlineStr, referenceDate)` — UTC calendar-date difference (avoids local timezone off-by-one bugs).
- `isExpired(deadlineStr, referenceDate)` — returns `true` when `daysLeft < 0`.
- `sortByNearestDeadline(scholarships, referenceDate)` — returns a new sorted array (nearest deadline first).
- `formatRupees(amount)` — pure Indian numbering formatter (`500000` -> `"5,00,000"`).

### `src/services/api.js`
- `fetchScholarships()` — async wrapper returning `scholarships.json` for now.

### `src/components/ProfileForm.jsx`
- Screen 1 form with:
  - `name` (optional)
  - `state` (all 28 Indian States + 8 Union Territories grouped via `<optgroup>`)
  - `category` (`General`, `OBC`, `SC`, `ST`, `EWS`)
  - `income` (number, `>= 0`)
  - `course` (`School`, `UG`, `PG`, `Diploma`, `PhD`)
  - `marks` (number, `0` to `100`, decimals allowed)
  - `gender` (`Male`, `Female`, `Other`)
- Inline validation via `validateProfile` (`noValidate` on `<form>`), clears field errors as the user edits, supports `initialProfile`, `isLoading`, `onSubmit`, and `onReset`.

### `src/App.jsx` & `src/App.css`
- App header ("Scholarship Finder", hackathon badge, tagline) + tricolor top strip + demo data notice.
- Fetches scholarships on mount (`isLoading`, `loadError` with Retry).
- **Important handoff note:** `src/App.jsx` currently renders a temporary **"Step 1 Verification Preview"** block below `ProfileForm` so Step 1 can be tested in the browser. In **Step 2**, replace that preview block with `<ScholarshipList />` + `<ScholarshipCard />`.

---

## 5. Multi-Device Workflow & Environment Gotchas
- **Windows PowerShell note:** On Windows machines where `npm.ps1` is blocked by PowerShell execution policy, run `npm.cmd run dev` / `npm.cmd install` / `npm.cmd run build` (or use Command Prompt / Git Bash).
- **Line endings:** `.gitattributes` enforces normalized `LF` line endings (`* text=auto eol=lf`) to prevent cross-device CRLF/LF merge conflicts.
- **Switching laptops without git conflicts:**
  1. Clone once on the new laptop: `gh repo clone jhasudhanshu999-eng/collect-life` (or `git clone https://github.com/jhasudhanshu999-eng/collect-life.git`).
  2. Install dependencies from the committed lockfile: `npm install` (or `npm.cmd install`).
  3. Always pull before starting a work session: `git pull --rebase origin main`.
  4. Commit and push cleanly after completing each screen (Step 2, Step 3, etc.) and keep `ROADMAP.md` / `MEMORY.md` updated.
