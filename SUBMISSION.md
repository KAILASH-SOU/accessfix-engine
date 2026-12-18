# Hackathon Submission Kit (Ready to Paste)

Fill in the bracketed URLs and your real user quote (from `HUMAN_TASKS.md`) before submitting at least 1 hour before the `19 Dec 2026, 03:30 AM IST` deadline.

---

## 1. Public Project Link (Live Deployed App)
`[PASTE YOUR LIVE VERCEL URL HERE — e.g. https://accessfix.vercel.app]`

---

## 2. Project Description (Purpose, Problem, Intended Audience, Accessibility Impact)

**AccessFix** is an open-source, privacy-first web tool that helps non-expert site maintainers find common, machine-detectable accessibility barriers in their HTML, generate minimal exact-offset source patches, automatically verify every fix without regressions, and preview **"What a screen reader hears"** before and after.

### The Problem
Millions of small websites — local NGOs, college clubs, community clinics, and neighborhood shops — are maintained by volunteers who have never heard of WCAG and cannot afford an accessibility audit. As a result, blind, low-vision, and keyboard-only visitors routinely hit unlabeled images, silent icon buttons, placeholder-only forms, unreadable color contrast, broken heading hierarchies, and hijacked tab orders. Existing scanners hand volunteers walls of WCAG jargon they cannot safely fix, while generic AI chats produce unverified full-file rewrites that often introduce new bugs.

### Intended Audience & Beneficiaries
- **Primary users**: Student volunteers, small NGO maintainers, and local business owners maintaining static HTML pages without accessibility training.
- **End beneficiaries**: Blind and low-vision screen reader users, keyboard-only navigators, and people who rely on strong text contrast — advancing **UN SDGs 3 (Good Health), 4 (Quality Education), 10 (Reduced Inequalities), and 11 (Sustainable Communities)**.

### How AccessFix Promotes Accessibility, Honesty & Privacy
- **"What a screen reader hears"**: Built directly from our semantic accessibility tree (implementing a documented subset of W3C AccName 1.2), showing Before (`"image, unlabeled"`, `"button, unlabeled"`) vs. After (`"image, Volunteers planting tree saplings..."`, `"button, Donate now"`) with green **`Verified`** badges.
- **Minimal verified patches**: Every edit uses exact `parse5` source offsets so unrelated lines stay byte-identical. After patching, AccessFix re-parses the output and re-runs all rules — marking a fix **`Verified`** only if the violation disappears with **0 regressions** and confirming strict **idempotency**.
- **Human autonomy & honesty**: Mechanical fixes (e.g., removing positive `tabindex`, minimal HSL lightness binary-search contrast adjustment that preserves brand hue) are labeled **`SAFE`**. Text drafts (alt descriptions, control labels, document language) are clearly labeled **`SUGGESTED · Review before publishing`**. Unresolvable CSS gradients or variables are reported honestly as **`Could not determine`**, and we explicitly state that automated checks cover only machine-detectable barriers rather than claiming full WCAG compliance.
- **Zero-storage privacy & own-app accessibility**: AccessFix has no database, stores nothing, never logs user HTML, sandboxes previews inside `<iframe sandbox="">` with scripts stripped, guards URL fetching against SSRF, and is itself built for full keyboard navigation, `aria-live` updates, `prefers-reduced-motion`, and ≥6.7:1 contrast across every UI color pair.
- **Reproducible evaluation**: Verified on a 50-run ground-truth mutation corpus (**90/90 detection & verification, 0 regressions, 100% idempotency, 1.69 ms avg/page**) and cross-checked against `axe-core` on 6 live W3C WAI Before/After Demo pages (**85.7% rule-presence agreement**, exact `img-alt` match across all 6 pages), published transparently at `/benchmark`.

> **Community feedback:** *"[PASTE YOUR 1–2 SENTENCE QUOTE FROM HUMAN TASK #2 HERE]"*

---

## 3. Screenshots Checklist (At Least 3 Mandatory)
- [ ] **Screenshot 1**: Main AccessFix workspace with *GreenRoots NGO Homepage* analyzed, showing Verification Report summary strip (`Verified`, `SAFE`, `SUGGESTED`, `Could not determine`, `0 Regressions`).
- [ ] **Screenshot 2**: **"What a screen reader hears"** side-by-side Before (`Barrier`) vs. After (`Verified`) panel.
- [ ] **Screenshot 3**: **Minimal Source Patch (Diff)** and/or **Safe Visual Preview (`<iframe sandbox="">`)** + **`/benchmark`** measured results table.

---

## 4. Technology Stack List
- **Language & Runtime**: TypeScript (strict mode), Node.js 20
- **Framework & UI**: Next.js 15 (App Router), React 19, Tailwind CSS v4, Lucide React
- **Pure Accessibility Engine**: `parse5` (HTML5 AST with exact source character offsets), `css-tree` (W3C CSS AST parser), `zod` (runtime schema & env validation)
- **Testing & CI**: Vitest (50 unit, API integration, SSRF & dogfooding tests), Playwright (E2E smoke test), ESLint (architectural purity boundaries), Prettier, GitHub Actions CI
- **Independent Benchmark Cross-Check (`bench/` only)**: `axe-core`, `jsdom` (excluded from runtime)
- **Deployment**: Vercel (free tier, stateless — zero database), multi-stage Dockerfile for local parity

---

## 5. Source Code Repository Link
`[PASTE YOUR PUBLIC GITHUB REPOSITORY URL HERE]`
