# collect-life Local (AWS-Free + Sarvam AI Edition)

A completely standalone, AWS-free local replica of **collect-life** powered by browser `localStorage` and **Sarvam AI** (`sarvam-105b` / `sarvam-105b-conversations`).

- **Zero AWS dependencies:** No Cognito, DynamoDB, S3, CloudFront, SNS, or Lambda required.
- **Sarvam AI Study Guide & Audit (`⌘J`):** Supports **both**:
  1. **`.env` keys** (`SARVAM_API_KEY` or comma-separated `SARVAM_API_KEYS` for automatic multi-key fallback), proxied server-side by Vite at `/api/sarvam/chat` to prevent browser CORS blocks and keep `.env` secrets out of frontend JS.
  2. **In-app key manager** inside **Settings** (or **Developer Console** via `Ctrl+Shift+D`, default passcode `collect-dev-2026`), allowing you to add, test, reorder, and toggle multiple Sarvam keys in `localStorage`.
- **Automatic Local Rule Engine fallback:** If no Sarvam key is active (or all keys hit quota), the app falls back seamlessly to its offline deterministic NLP rule engine.

---

## Quick Start

1. **Install dependencies:**
   ```bash
   cd collect-life-local
   npm install
   ```
   *(On Windows PowerShell if `npm.ps1` is blocked, use `npm.cmd install`.)*

2. **Configure Sarvam AI key(s) (optional — can also add in Settings UI):**
   Edit `collect-life-local/.env`:
   ```env
   SARVAM_API_KEY=your_sarvam_api_subscription_key
   # Or multiple keys for automatic fallback:
   # SARVAM_API_KEYS=key_1,key_2
   SARVAM_MODEL=sarvam-105b
   ```

3. **Run locally:**
   ```bash
   npm run dev
   ```

4. **Run tests & production build check:**
   ```bash
   npm test
   npm run build
   ```
