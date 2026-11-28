# collect-life — Scholarship Finder (IIT Bombay Techfest x AWS Campus to Cloud)

A mobile-friendly React + Vite web app that helps Indian students discover scholarships they actually qualify for, with clear match reasons, deadline countdowns, a documents checklist, and direct apply links.

> **Multi-laptop handoff:** See [MEMORY.md](./MEMORY.md) for architecture rules, current implementation details, and environment notes, and [ROADMAP.md](./ROADMAP.md) for the remaining build & AWS deployment steps.

---

## Current Status
- **Step 1 (Done):** Project setup, 10 sample placeholder schemes (`src/data/scholarships.json`), pure AWS Lambda-ready matcher (`src/logic/matcher.js`), data service (`src/services/api.js`), validated profile form (`src/components/ProfileForm.jsx`), and a Step 1 match preview in `src/App.jsx`.
- **Step 2 (Next):** `ScholarshipList.jsx` and `ScholarshipCard.jsx`
- **Step 3 (Planned):** `ScholarshipDetails.jsx` with interactive documents checklist

*(Note: All entries in `src/data/scholarships.json` are currently sample placeholders marked `"sample": true` for development/testing.)*

---

## Folder Structure
```text
src/
  data/
    scholarships.json      # 10 sample placeholder schemes (sample: true)
  logic/
    matcher.js             # Pure JS eligibility & deadline helpers (Lambda-ready)
  services/
    api.js                 # Single data-fetch wrapper (swap to API Gateway later)
  components/
    ProfileForm.jsx        # Screen 1: Student profile form & validation
  App.jsx                  # Main app shell & state
  App.css                  # Plain responsive CSS (saffron/green/blue accents)
  main.jsx                 # React entry point
```

---

## Setup on a New Laptop

1. **Clone the repository:**
   ```bash
   gh repo clone jhasudhanshu999-eng/collect-life
   cd collect-life
   ```
   *(Or with plain git: `git clone https://github.com/jhasudhanshu999-eng/collect-life.git`)*

2. **Install dependencies:**
   ```bash
   npm install
   ```
   *(On Windows PowerShell if `npm.ps1` is blocked by execution policy, run `npm.cmd install`.)*

3. **Run the local dev server:**
   ```bash
   npm run dev
   ```
   *(Or `npm.cmd run dev` in Windows PowerShell.)*

4. **Production build check:**
   ```bash
   npm run build
   ```

---

## Git Sync Tip (Avoid Conflicts Across Devices)
Before making edits on either laptop:
```bash
git pull --rebase origin main
```
After finishing a step:
```bash
git add -A
git commit -m "Describe what you built"
git push origin main
```