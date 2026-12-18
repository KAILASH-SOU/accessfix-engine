# AccessFix

**Find common, machine-detectable accessibility barriers in HTML, generate minimal exact-offset source patches, verify every fix automatically, and preview what a screen reader hears — with zero storage and zero jargon.**

Built for **Hack4Service: AccessHack** (UN SDGs 3, 4, 10, 11).

---

## Why AccessFix Exists

Millions of small websites — neighborhood NGOs, college clubs, community clinics, and local shops — are maintained by student volunteers who have never heard of WCAG and cannot afford a professional accessibility audit.

- **Existing checkers** output dense WCAG violation codes that non-experts cannot safely translate into code edits.
- **Generic LLM chats** rewrite entire HTML blocks with unverified guesses and subtle regressions.

**AccessFix** bridges that gap for volunteers like *Priya* (our fictional design persona maintaining an NGO site):
1. Paste HTML (or click one of 3 built-in broken demo pages, or fetch a public URL through our SSRF-safe proxy).
2. Inspect plain-language barriers and **"What a screen reader hears"** side by side (Before vs. After).
3. Review minimal, exact-offset patches labeled **`SAFE`** (mechanical & certain) vs. **`SUGGESTED · Review before publishing`** (human wording confirmation).
4. Trust every green **`Verified`** badge — AccessFix re-parses the patched HTML and re-runs all rules to confirm the barrier is gone with **0 regressions** and **100% idempotency**.

---

## What AccessFix Checks & Fixes

### Core (MUST) Rules
| Rule | What It Catches | Fix Strategy | Confidence |
| :--- | :--- | :--- | :--- |
| `img-alt` | `<img>` missing `alt` attribute (allows decorative `alt=""`) | Inserts draft `alt="..."` via pluggable `AltTextProvider` | `SUGGESTED` |
| `control-name` | Unnamed buttons, links, inputs, selects, textareas (using documented W3C AccName subset; `placeholder` is **never** a name) | Inserts descriptive `aria-label="..."` | `SUGGESTED` |
| `color-contrast` | Resolvable text below `4.5:1` (`3.0:1` large text) via `<style>` + inline + inheritance; reports **"could not determine"** on gradients/images/`var()` | Binary-searches HSL lightness holding hue fixed for smallest passing color | `SAFE` |
| `heading-order` | Skipped heading levels (`h1 → h4`) and missing `<h1>` | Patches only the 2-char tag name (`h4 → h2`), preserving all classes/styles | `SAFE` (skip) / `SUGGESTED` (missing `h1`) |
| `html-lang` & `document-title` | Missing `lang` or `<title>` on full HTML documents | Inserts `lang="en"` and `<title>` drafted from `<h1>` | `SUGGESTED` |
| `positive-tabindex` | `tabindex > 0` hijacking keyboard Tab order | Removes `tabindex` on natively focusable controls or sets `tabindex="0"` | `SAFE` |

### Additional (SHOULD) Features
- **`landmark-main`**: Detects missing `<main>` landmark on full documents and wraps primary body sections (`SUGGESTED`).
- **`generic-link-text`**: Flags vague link text (`"click here"`, `"read more"`) and drafts a destination `aria-label` from `href` (`SUGGESTED`).
- **SSRF-safe URL fetcher (`/api/fetch-url`)**: Allows only `http`/`https`, blocks localhost/private/link-local/cloud metadata (`169.254.169.254`) IPv4 & IPv6 ranges, re-validates every redirect, and enforces timeouts and byte caps.
- **Multi-stage `Dockerfile`**: Local Node 20 production parity.

---

## Measured Benchmark (Reproducible via `npm run bench`)

All numbers below are measured directly by [`bench/run-bench.ts`](bench/run-bench.ts) and committed in [`bench/results.json`](bench/results.json) (also viewable live at `/benchmark`):

- **Ground-Truth Mutation Corpus** (5 self-authored clean pages starting at `0` violations → 50 single-rule & combined-rule mutated runs, 90 injected defects):
  - **Detection recall**: `90 / 90` (**100%**)
  - **Fixes VERIFIED**: `90 / 90` (**100%**)
  - **Regressions introduced**: **0**
  - **Idempotency**: `50 / 50` (**100%**)
  - **Average runtime**: **1.69 ms / page**
- **Real Public Pages — Agreement with `axe-core`** (6 live W3C WAI Before/After Demo pages; HTML never committed):
  - **Rule-presence agreement**: `36 / 42` (**85.7%**)
  - **Exact violation-count agreement**: `33 / 42` (**78.6%**) — including exact `33/33`, `39/39`, and `24/24` matches on `img-alt` across all three W3C BAD "Before" pages and `0/0` across all three "After" pages.

> **Honest Scope & Privacy Guarantee:** AccessFix finds and fixes common, machine-detectable barriers in static HTML and inline/`<style>` CSS only. It does **not** certify full WCAG compliance and does not execute page JavaScript. It has **no database**, stores nothing, and never logs user HTML.

---

## Run Locally in Under 5 Minutes

**Prerequisites:** Node.js 20+ and npm.

```bash
git clone https://github.com/KAILASH-SOU/accessfix-engine.git
cd accessfix-engine
cp .env.example .env.local
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) (main patcher) and [http://localhost:3000/benchmark](http://localhost:3000/benchmark) (measured benchmark).

### Useful Commands
```bash
npm run verify      # ESLint + TypeScript strict check + Vitest suite + Next.js build
npm run test        # 50 Vitest unit, API integration, security & dogfooding tests
npm run test:e2e    # Playwright end-to-end smoke test
npm run bench       # Re-run mutation corpus & live axe-core agreement benchmark
```

---

## Architecture & Documentation

- **[ARCHITECTURE.md](ARCHITECTURE.md)** — Layered architecture & Mermaid dependency diagram (pure `src/engine/` enforced by ESLint).
- **[CODE_WALKTHROUGH.md](CODE_WALKTHROUGH.md)** — Guided file-by-file reading order and full `POST /api/analyze` trace.
- **[LEARN_THE_CORE.md](LEARN_THE_CORE.md)** — Deep dive on `accname`, `contrast`, and `patch + verify` with pseudocode, edge cases, and 30 interview Q&As.
- **[DECISIONS.md](DECISIONS.md)** — Every stack decision and one-line dependency justification.
- **[ASSUMPTIONS.md](ASSUMPTIONS.md)** — Explicit assumptions and edge-case defaults.
- **[ACCESSIBILITY_REPORT.md](ACCESSIBILITY_REPORT.md)** — Own-app accessibility checklist and measured palette contrast ratios.
- **[DEMO_RUNBOOK.md](DEMO_RUNBOOK.md)**, **[PITCH.md](PITCH.md)**, **[SUBMISSION.md](SUBMISSION.md)**, **[HUMAN_TASKS.md](HUMAN_TASKS.md)** — Live demo runbook, judge Q&A kit, submission copy, and manual verification checklist.

---

## Screenshots

*(Add your 3+ live screenshots captured during Human Task #3 under `docs/screenshots/` and embed them here before final submission.)*

1. **GreenRoots NGO Sample — Verification Summary & Issues**: `docs/screenshots/01-summary.png`
2. **"What a screen reader hears" (Before vs. After + Verified Badges)**: `docs/screenshots/02-screen-reader.png`
3. **Minimal Source Patch Diff & Sandboxed Safe Visual Preview**: `docs/screenshots/03-diff-preview.png`
4. **Measured `/benchmark` Page**: `docs/screenshots/04-benchmark.png`

---

## Tech Stack

- **Language & Runtime**: TypeScript (strict mode), Node.js 20
- **Framework & UI**: Next.js 15 (App Router), React 19, Tailwind CSS v4, Lucide Icons
- **Core Engine**: `parse5` (exact source offsets), `css-tree` (CSS AST parsing), `zod` (runtime validation)
- **Testing & Quality**: Vitest, Playwright, ESLint (with architectural import boundaries), Prettier, GitHub Actions CI
- **Benchmark Cross-Check (`bench/` only)**: `axe-core` + `jsdom` (strictly forbidden in `src/`)
- **Hosting**: Vercel (free tier, zero database)
