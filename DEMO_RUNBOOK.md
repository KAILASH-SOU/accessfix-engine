# AccessFix — Live Demo Runbook & Fallback Plan

Follow this checklist step by step during live judging or demo video recording so the core flow lands flawlessly every time.

---

## Pre-Flight Checklist (10 Minutes Before Demo)
1. Confirm `DEMO_MODE=true` on the deployed Vercel URL (verify via `GET /api/health` → `{ "status": "ok", "demoMode": true }`).
2. Open two browser tabs beforehand:
   - Tab 1: Live app `/`
   - Tab 2: Live `/benchmark`
3. Keep a local backup terminal ready (`npm run start` on `http://localhost:3000`) in case conference Wi-Fi drops.
4. Confirm browser zoom is at `100%` (and be ready to press `Cmd +` to `200%` if a judge asks about zoom accessibility).

---

## Step-by-Step Core Flow (2.5 – 3 Minutes)

### Step 1: Set the Story (20 seconds)
- "Meet Priya, a student volunteer maintaining a small NGO website. She's never heard of WCAG. Automated checkers hand her a jargon list she can't act on, and ChatGPT hands her unverified rewrites."

### Step 2: One-Click Broken NGO Demo (30 seconds)
- Click **"GreenRoots NGO Homepage"** under *Try a broken demo page in one click*.
- Point out the **Verification Report** strip:
  - Barriers found, **Fixes verified** (green badge), **SAFE fixes** vs. **SUGGESTED (review)**, **Could not determine (`1`)**, **Regressions (`0`)**, and **Idempotent: Yes**.

### Step 3: The "Wow" Moment — "What a screen reader hears" (45 seconds)
- On the default active tab (**What a screen reader hears**), compare **Before patching** vs. **After patching**:
  - Before: `"image, unlabeled"`, `"button, unlabeled"`, `"email input, unlabeled"`, `"link, \"click here\" (vague destination)"`.
  - After: `"image, Volunteers planting tree saplings in a community park"`, `"button, Donate now"`, `"email input, Enter your email for updates"`, `"link, Read about Impact report"` — each paired with a green **`Verified`** badge.
  - Optional: click **"Listen (Before)"** then **"Listen (After)"** for 3 seconds if audio is shared.

### Step 4: Honesty, Minimal Diff & Security (45 seconds)
- Click **Issues & Verified Fixes** tab:
  - Show the `color-contrast` card: `SAFE fix` + before/after color swatches & contrast ratio (`#94a3b8` → darkened minimal-change color passing `≥4.5:1`) AND the gradient card honestly labeled **`Could not determine`** ("we never guess over gradients").
  - Show `SUGGESTED · Review before publishing` on alt text so humans stay in control.
- Click **Minimal Source Patch** tab:
  - Show the exact-offset diff: only the offending lines changed; every other line stayed byte-identical. Mention **Copy fixed HTML**.
- Click **Safe Visual Preview** tab:
  - Point out `<iframe sandbox="">` with scripts and `on*` handlers stripped so untrusted HTML cannot XSS the user.

### Step 5: Technical Depth & Benchmark (20 seconds)
- Switch to Tab 2 (`/benchmark`):
  - Highlight **90/90 (100%) recall & verification, 0 regressions, 100% idempotency, ~1.7 ms/page** on our mutation corpus, plus **85.7% rule-presence agreement with `axe-core`** on live W3C WAI Before/After Demo pages — while calling out our honest static-HTML limitations.

---

## Offline / Failure Fallback Plan

| Failure Scenario | Immediate Fallback |
| :--- | :--- |
| **Venue Wi-Fi drops or Vercel times out** | Switch to local backup tab `http://localhost:3000`. Because `DEMO_MODE=true` uses `CachedDemoAltTextProvider` and zero external APIs, the entire app + all 3 demo pages + `/benchmark` work **100% offline**. |
| **A live public URL fails to fetch in URL loader** | Explain our SSRF/timeout guardrail ("blocks internal IPs and slow/non-HTML targets") and click one of the 3 built-in demo samples or paste raw HTML directly. |
| **Web Speech audio muted on conference laptop** | Skip the "Listen" button and read 2 lines aloud directly from the Before/After `"What a screen reader hears"` cards. |
| **Judge pastes malicious `<script>alert(1)</script>` HTML** | Smile and run it! Show the **Safe Visual Preview** tab executing zero scripts thanks to `sanitizeHtmlForPreview` + `<iframe sandbox="">`, while the engine still analyzes and patches the page cleanly. |
