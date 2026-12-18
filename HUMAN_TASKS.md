# Human Tasks Checklist

These four items cannot be completed by an AI agent and require you before final submission (`19 Dec 2026, 03:30 AM IST`, submit by `02:30 AM IST`).

## 1. Real Assistive-Tech Manual Verification (Keyboard + Screen Reader)
- Open the live deployed AccessFix app in Chrome/Safari.
- Navigate the **entire** flow using only `Tab`, `Shift+Tab`, `Enter`, `Space`, and Arrow keys (do not touch the mouse). Verify the "Skip to main content" link appears on first Tab press and every focus ring is clearly visible.
- Turn on **VoiceOver** (`Cmd + F5` on macOS) or **NVDA** (Windows):
  - Load one of the built-in broken sample pages and activate **Analyze & Fix**.
  - Confirm the `aria-live` status region announces when analysis completes and how many barriers were found/verified.
  - Step through the **"What a screen reader hears"** panel and the **Issues & Fixes** cards to verify headings, badges, and buttons are announced clearly.
- Record your notes (2–4 bullet points) under the **Manual Screen Reader Test Notes** section of `ACCESSIBILITY_REPORT.md`.

## 2. User Validation Quote (1 Real Person)
- Speak briefly (5 minutes) with one person who either uses assistive technology (screen reader / keyboard-only / high-contrast mode) or maintains a small club/NGO/local website.
- Show them a 60-second demo of AccessFix ("What a screen reader hears" + verified patch).
- Ask what felt most helpful or what they would still want improved, and paste a genuine 1–2 sentence quote (with their permission / anonymized role like *"— Student club web volunteer"*) into `SUBMISSION.md` and `README.md`.

## 3. Capture Mandatory Screenshots (≥ 3) & Optional Demo Video (1–5 min)
- Take at least **3 clear, high-resolution screenshots** of the live app:
  1. **Hero + Broken NGO Sample loaded** with violations summary and green **Verified** badges.
  2. **"What a screen reader hears" (Before vs. After)** side-by-side comparison.
  3. **Minimal Source Diff + Safe Sandboxed Before/After Preview** (and/or the `/benchmark` results page).
- Save them under `docs/screenshots/` (or upload directly to the hackathon submission form) and link them in `README.md`.
- Optional (recommended for judges): record a 2–3 minute screen + voiceover walkthrough following `PITCH.md` and `DEMO_RUNBOOK.md`.

## 4. Deploy & Submit Form (at least 1 hour before deadline — by `02:30 AM IST`)
- Push this repo to a public GitHub repository.
- Connect the GitHub repo to **Vercel** (free tier) or run `npx vercel --prod` (set `DEMO_MODE=true` in Vercel environment variables so the live demo never depends on external keys).
- Verify the live URL loads `/`, `/benchmark`, and `/api/health`.
- Paste the ready-made submission text from `SUBMISSION.md` along with:
  1. Live Vercel URL
  2. Public GitHub repository URL
  3. Project description (from `SUBMISSION.md`, plus your quote from Task #2)
  4. Technology stack list (from `SUBMISSION.md`)
  5. At least 3 screenshots (and optional demo video link)
