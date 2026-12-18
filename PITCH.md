# AccessFix — Pitch, Demo Scripts, Slides & 15 Judge Q&As

---

## 1. 60-Second Elevator Pitch

> Most accessibility tools were built for enterprise compliance teams, not for Priya — a student volunteer maintaining a small NGO website. Existing scanners hand her 40 lines of WCAG jargon she can't fix, while pasting HTML into ChatGPT gives unverified guesses that often break her page.
>
> We built **AccessFix**: paste any web page's HTML, and our pure-TypeScript engine finds common machine-detectable barriers, generates **minimal exact-offset source patches** leaving every unrelated line byte-identical, **re-parses to verify every fix** with zero regressions, and shows **"What a screen reader hears"** side by side before and after.
>
> Every fix is honestly labeled `SAFE` or `SUGGESTED — review before publishing`, unresolvable gradient contrast is reported as *"could not determine"* instead of guessed, and nothing is ever stored or logged. On our ground-truth mutation benchmark, AccessFix verified **100% of 90 injected defects with 0 regressions in under 2 milliseconds per page**, and matched `axe-core` rule-for-rule across **85.7%** of checks on W3C's official Before/After Demo pages.

---

## 2. 3-Minute Live Demo Script

1. **0:00–0:30 — The Human Problem**: Introduce Priya (NGO student volunteer) and the end beneficiaries (blind screen-reader users, keyboard-only visitors, low-vision readers). Align with UN SDGs 3, 4, 10, and 11.
2. **0:30–1:15 — One-Click Demo & "What a screen reader hears"**: Load *GreenRoots NGO Homepage*. Walk straight down the **Before** column (`image, unlabeled`, `button, unlabeled`, `email input, unlabeled`) to the **After** column with clear descriptions and green **`Verified`** badges.
3. **1:15–2:00 — Honest Fixes & Hard Engineering**: Open **Issues & Verified Fixes**. Highlight (a) binary-search contrast adjustment keeping the brand hue, (b) `"Could not determine"` on the gradient banner (never guessing), and (c) `SAFE` vs. `SUGGESTED · Review before publishing`.
4. **2:00–2:30 — Minimal Diff & Security**: Open **Minimal Source Patch** (show untouched lines stay byte-identical via `parse5` offsets) and **Safe Visual Preview** (`<iframe sandbox="">` + stripped scripts).
5. **2:30–3:00 — Measured Benchmark & Privacy**: Open `/benchmark`, share real measured mutation-corpus and W3C BAD `axe-core` agreement metrics, and close with zero-storage privacy and our own app's keyboard/contrast accessibility.

---

## 3. Optional 1–5 Minute Demo Video Script (~2m 30s)

- **0:00–0:20 (Hook)**: Screen recording of a broken NGO site with voiceover reading what a screen reader actually hears: *"image, unlabeled... button, unlabeled... click here."*
- **0:20–0:45 (Solution)**: Cut to AccessFix homepage. One click on *GreenRoots NGO Homepage*. Instant Verification Report appears in milliseconds.
- **0:45–1:20 (Differentiator)**: Zoom into **"What a screen reader hears"** Before vs. After with green **Verified** badges.
- **1:20–1:55 (Under the Hood)**: Briefly show the **Issues** tab (contrast swatches + "Could not determine" honesty), **Minimal Diff** tab, and **Safe Preview** (`sandbox=""`).
- **1:55–2:20 (Proof)**: Scroll `/benchmark` showing 90/90 mutation recall & verification, 0 regressions, 100% idempotency, and W3C BAD `axe-core` agreement.
- **2:20–2:30 (Close)**: Zero storage, open source, keyboard-accessible UI. *"Making accessibility actionable for every volunteer on the web."*

---

## 4. Slide Deck Outline (8 Slides)

1. **Title**: AccessFix — Minimal, Verified Accessibility Fixes & Screen-Reader Preview.
2. **The Problem**: Small NGOs/clubs/shops lack budget for audits; checkers give jargon, LLMs give unverified rewrites.
3. **Target User & Impact**: Priya (volunteer) → Blind, low-vision & keyboard-only visitors (UN SDGs 3, 4, 10, 11).
4. **Live Product Tour**: Paste HTML → "What a screen reader hears" → `SAFE`/`SUGGESTED` + green `Verified` badge.
5. **The 5 Real Engineering Pillars**: W3C AccName subset, CSS contrast + HSL lightness binary search, `parse5` exact-offset patching, re-parse verification loop, strict idempotency.
6. **Honesty, Privacy & Security**: Never claims "WCAG compliant", reports `"could not determine"`, zero database / zero HTML logging, `<iframe sandbox="">` + SSRF-safe URL fetcher.
7. **Measured Benchmark**: Mutation corpus (90/90 recall & verified, 0 regressions, 1.69 ms/page) + W3C BAD `axe-core` agreement (85.7% presence / exact `img-alt` counts).
8. **What's Next & Live Link**: External CSS resolution, VS Code / GitHub Action integration, live Vercel URL & repo QR code.

---

## 5. 15 Likely Judge Questions & Strong Answers

1. **Why didn't you just use `axe-core` inside your product?**
   `axe-core` detects issues inside a live browser DOM, but it does **not** generate minimal source-offset patches, verify patches, or explain fixes in plain language for non-experts. More importantly, building our own pure-TypeScript engine on `parse5` + `css-tree` gives exact character offsets for byte-identical diffs and lets us use `axe-core` *only* in `bench/` as an independent cross-check.
2. **Why not just ask ChatGPT or Claude to fix the HTML?**
   LLMs rewrite unrelated lines, hallucinate attributes, invent contrast colors that still fail 4.5:1, and never re-parse to verify zero regressions. AccessFix's correctness never depends on an LLM — every patch is deterministic, exact-offset, and re-verified by our engine.
3. **How do you actually verify a fix?**
   After applying the minimal patch, `verify.ts` re-parses `patchedHtml` from scratch with `parse5`, rebuilds the CSS index and accessibility tree, and re-runs every rule. A fix receives a green **`Verified`** badge *only* if its targeted violation is eliminated AND zero new violations (`regressions`) appeared. We also run a second pass to confirm strict idempotency.
4. **What does AccessFix NOT catch?**
   We are completely upfront about this in the UI and docs: automated static checks cannot judge whether an image's `alt` wording matches the actual pixels, cannot evaluate keyboard focus traps in JavaScript, cannot check captions on videos, and cannot compute contrast over gradients, background images, or external CSS stylesheets. That's why we never claim "WCAG compliant."
5. **How do you protect user privacy?**
   Stateless by design: zero database, zero user accounts, zero cookies, and zero analytics on user HTML. Our structured logger (`src/infra/logger.ts`) explicitly redacts `html`, `patchedHtml`, `snippet`, and auth fields — verified by an automated unit test.
6. **How does your contrast fix avoid ruining a website's brand colors?**
   Instead of turning everything `#000000`, `findClosestPassingColor()` converts the foreground color to HSL, keeps Hue and Saturation fixed, and binary-searches Lightness in both darker and lighter directions for the smallest `|ΔL|` whose quantized 8-bit hex reaches `4.5:1` (or `3.0:1` for large text).
7. **What happens if a page has a gradient background or CSS variable (`var(--muted)`)?**
   Our CSS resolver immediately returns `status: "unresolvable"`, and the UI displays a neutral **`Could not determine`** badge explaining why. We never guess contrast.
8. **How do you prevent XSS when previewing untrusted user HTML?**
   Defense in depth: `sanitizeHtmlForPreview()` strips `<script>`, `<iframe>`, `<object>`, `<embed>`, `<meta http-equiv="refresh">`, `on*` inline handlers, and `javascript:` URLs from the preview copy, AND mounts it strictly inside `<iframe sandbox="">` with no `allow-scripts` and no `allow-same-origin`.
9. **Isn't a "Fetch from URL" feature vulnerable to SSRF attacks?**
   Yes — if built naively. Our `fetchHtmlSafely()` allows only `http`/`https`, blocks `localhost`/`.local`/`.internal`, resolves DNS and rejects private RFC1918, loopback, link-local, multicast, IPv6 internal, and cloud metadata (`169.254.169.254`) IPs, re-checks *every* redirect manually, and enforces timeouts and a 200 KB streaming cap — all covered by unit tests.
10. **What if two fixes try to edit the same HTML tag?**
    `patch.ts` merges compatible same-tag attribute insertions (`style` + `aria-label`) and same-attribute inline style updates cleanly, validates multi-edit fixes atomically (all-or-nothing), and rejects truly overlapping lower-priority edits explicitly as `SKIPPED_CONFLICT` instead of corrupting HTML.
11. **Why does your benchmark show 85.7% agreement with `axe-core` instead of 100%?**
    Because we report real measured output! On W3C's 6 Before/After Demo pages, we matched `axe-core` 100% exactly on `img-alt` (`33/33`, `39/39`, `24/24`, and `0/0` on all 3 After pages) and `html-lang`. The 6 differences came from `landmark-main` (W3C's 2009 HTML4 demo lacks `<main>`, and `axe-core` skips `landmark-one-main` in non-visual `jsdom` while our static check flags it) and `<input type="image">` mapping.
12. **How do you ensure AccessFix itself is accessible?**
    Semantic landmarks, skip-to-content link, visible 3px `:focus-visible` outlines, roving-tabindex keyboard tabs, `aria-live="polite"` announcements, icon+text badges (zero color-only indicators), `prefers-reduced-motion`, every palette pair verified ≥6.7:1 (far above 4.5:1), and dogfooded through our own engine (`tests/app/own-accessibility.test.ts`) plus manual screen-reader testing.
13. **What if an AI/LLM provider goes down during a demo or for a user?**
    The engine's correctness never depends on an LLM. `AltTextProvider` defaults to deterministic filename/context heuristics (`HeuristicAltTextProvider`) and offline-safe `CachedDemoAltTextProvider` in `DEMO_MODE=true`.
14. **How fast is it? Can it scale to real websites?**
    On our 50-run mutation benchmark, parsing + CSS resolution + a11y tree + 9 rules + patching + re-parse verification + idempotency check averages **1.69 ms per page**, and even 41 KB real W3C pages complete in ~40–140 ms with zero database contention.
15. **How would you extend AccessFix after this hackathon?**
    Three natural next steps: (1) a GitHub Action / CLI running the exact same pure `src/engine` on pull requests, (2) SSRF-guarded external stylesheet fetching, and (3) JSX/TSX AST offset patching for React teams.
