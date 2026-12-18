# Code Walkthrough — How to Read & Defend Every File

Read the repository in the order below (bottom-up from pure domain engine to UI) so you can explain any line cleanly to hackathon judges or SDE interviewers.

---

## 1. Pure Core Engine (`src/engine/` — Zero I/O, ESLint-Enforced)

1. **[src/engine/types.ts](src/engine/types.ts)**
   Defines the shared domain vocabulary (`Violation`, `TextEdit`, `PlannedFix`, `Fix`, `Patch`, `ScreenReaderItem`, `A11yNode`, `Report`). Start here so every downstream function signature makes immediate sense.
2. **[src/engine/parse.ts](src/engine/parse.ts)**
   Wraps `parse5` with `sourceCodeLocationInfo: true` to build a tree of `ParsedElement` nodes carrying deterministic `nodePath`s (`html>body>main>img[0]`), ID and `<label for>` indexes, and exact character offsets (`startTagSpan`, `endTagSpan`, `attrLocations`).
3. **[src/engine/accname.ts](src/engine/accname.ts)**
   Implements our documented subset of the W3C Accessible Name algorithm (AccName 1.2): `aria-labelledby` (with cycle guard) → `aria-label` → `<label for>` → wrapping `<label>` → `alt` → `value` → content → `title`, deliberately excluding `placeholder`.
4. **[src/engine/a11y-tree.ts](src/engine/a11y-tree.ts)**
   Projects `ParsedDocument` into a lightweight semantic Accessibility Tree (`A11yNode[]`) with implicit/explicit ARIA roles, accessible names, heading levels, focusability, and hidden state.
5. **[src/engine/css/colors.ts](src/engine/css/colors.ts)**
   Parses `#rgb/#rgba/#rrggbb/#rrggbbaa`, `rgb()/rgba()`, `hsl()/hsla()`, and all 148 CSS named colors, converts sRGB ↔ HSL, and performs Porter-Duff alpha compositing over backdrops. Returns `null` on dynamic values (`var()`, gradients, `url()`).
6. **[src/engine/css/contrast.ts](src/engine/css/contrast.ts)**
   Computes WCAG 2.x relative luminance and contrast ratios (`[1, 21]`), and runs two-directional binary search over HSL lightness (holding hue & saturation fixed) to find the closest quantized 8-bit hex color passing `4.5:1` (or `3.0:1` for large text).
7. **[src/engine/css/resolver.ts](src/engine/css/resolver.ts)**
   Uses `css-tree` to parse `<style>` blocks and inline `style` attributes, resolves tag/`.class`/`#id`/compound selector specificity + source order + DOM inheritance, and immediately returns `status: "unresolvable"` whenever a dynamic value blocks deterministic calculation.
8. **[src/engine/rules/rule.ts](src/engine/rules/rule.ts)** & **[src/engine/rules/index.ts](src/engine/rules/index.ts)**
   Defines the Open/Closed `Rule` interface and ordered rule registry (`MUST_RULES` + `SHOULD_RULES`).
9. **Individual Rules (`src/engine/rules/*.ts`)**
   - `img-alt.ts`: flags `<img>` without `alt` (respecting decorative `alt=""`), emits `SUGGESTED` fix.
   - `control-name.ts`: flags unnamed buttons, links, inputs, selects, textareas (even with `placeholder`), emits `SUGGESTED` `aria-label`.
   - `color-contrast.ts`: flags resolvable text below `4.5:1`/`3.0:1` (`SAFE` minimal lightness fix) and reports `"could not determine"` when unresolvable.
   - `heading-order.ts`: flags missing `<h1>` and skipped levels (`h1 → h4`), editing only the 2-character tag name so attributes and inline styles never conflict.
   - `html-lang.ts` & `document-title.ts`: full-document checks for `<html lang>` and `<title>`.
   - `positive-tabindex.ts`: removes `tabindex > 0` on natively focusable controls or converts custom elements to `tabindex="0"` (`SAFE`).
   - `landmark-main.ts` & `generic-link-text.ts`: SHOULD rules adding `<main>` landmark and clarifying vague `"click here"` links.
10. **[src/engine/patch.ts](src/engine/patch.ts)**
    Merges compatible same-tag attribute insertions and same-attribute inline `style` updates, atomically rejects irreconcilable overlapping edits as `skippedEdits`, applies edits strictly from highest offset to lowest (keeping all untouched lines byte-identical), and generates an LCS unified diff.
11. **[src/engine/verify.ts](src/engine/verify.ts)**
    Re-parses `patchedHtml`, rebuilds the accessibility tree, re-runs all rules, marks a fix `VERIFIED` **only** when its targeted violation disappears with `0` regressions, and runs a second pass to verify strict idempotency.
12. **[src/engine/screen-reader.ts](src/engine/screen-reader.ts)** & **[src/engine/sanitize.ts](src/engine/sanitize.ts)**
    Generates authentic Before/After screen-reader speech announcements (`"image, unlabeled"` → `"image, Volunteers planting..."`) and strips active scripts/`on*` handlers/`javascript:` URLs for the sandboxed visual preview copy.
13. **[src/engine/pipeline.ts](src/engine/pipeline.ts)**
    Pure top-level function `runEngine(rawHtml, options)` tying all six stages together into a single `Report`.

---

## 2. Services & Runtime Adapters (`src/services/`, `src/infra/`)

14. **[src/services/alt-text-provider.ts](src/services/alt-text-provider.ts)**, **[src/infra/heuristic-alt-text.ts](src/infra/heuristic-alt-text.ts)**, **[src/infra/cached-demo-alt-text.ts](src/infra/cached-demo-alt-text.ts)**
    Dependency-inverted `AltTextProvider` interface with deterministic filename/context heuristics and an offline-safe `DEMO_MODE` cache.
15. **[src/services/fix-service.ts](src/services/fix-service.ts)** & **[src/services/audit-service.ts](src/services/audit-service.ts)**
    Orchestrate `AltTextProvider` + `runEngine()` via constructor-injected dependencies.
16. **[src/infra/config.ts](src/infra/config.ts)**, **[src/infra/logger.ts](src/infra/logger.ts)**, **[src/infra/rate-limiter.ts](src/infra/rate-limiter.ts)**, **[src/infra/url-fetcher.ts](src/infra/url-fetcher.ts)**
    Zod-validated env config, privacy-redacting JSON logger (never logs HTML), sliding-window rate limiter (injectable `Clock`), and SSRF-safe URL fetcher (scheme, hostname, DNS IP blocklist, redirect re-check, timeout, size cap).

---

## 3. Next.js API Routes & Accessible UI (`src/app/`)

17. **API Routes**: `api/health/route.ts`, `api/samples/route.ts`, `api/analyze/route.ts`, `api/fetch-url/route.ts`.
18. **UI**: `layout.tsx` (landmarks + skip link), `globals.css` (`:focus-visible`, `prefers-reduced-motion`, high-contrast tokens), `page.tsx`, `benchmark/page.tsx`, and components (`Workspace.tsx`, `ScreenReaderPanel.tsx`, `ViolationsList.tsx`, `DiffPanel.tsx`, `SafePreview.tsx`).

---

## 4. End-to-End Request Flow (`POST /api/analyze`)

1. **API Boundary (`src/app/api/analyze/route.ts`)**: Checks `SlidingWindowRateLimiter`, parses JSON with `AnalyzeRequestSchema` (Zod), enforces `MAX_HTML_BYTES` (`200 KB`), and picks `CachedDemoAltTextProvider` (when `DEMO_MODE=true`) or `HeuristicAltTextProvider`.
2. **Service Layer (`src/services/fix-service.ts`)**: Quickly scans for `<img>` tags missing `alt`, asks `AltTextProvider` for draft `AltTextHint[]`, and calls `runEngine(html, { rules, altTextHints, applySuggested })`.
3. **Engine Pipeline (`src/engine/pipeline.ts`)**:
   - `parseHtmlDocument` parses HTML via `parse5` with exact source offsets.
   - `buildCssIndex` parses `<style>` blocks via `css-tree`; `buildA11yTree` computes roles and accessible names via `accname.ts`.
   - Each `Rule` in `DEFAULT_RULES` runs independently, producing `Violation[]` and `PlannedFix[]`.
   - `applyPatches` resolves overlaps, merges same-tag edits, applies offsets descending, and produces `patchedHtml` + unified diff.
   - `verifyPatch` re-parses `patchedHtml`, re-runs all rules, verifies every fix with 0 regressions, and runs a second pass to confirm `isIdempotent`.
   - `buildScreenReaderPreview` builds Before/After speech lines; `sanitizeHtmlForPreview` strips active content for `<iframe sandbox="">`.
4. **Response & Privacy Logging**: Logs *only* aggregate counts and `durationMs` (never HTML) and returns the complete `Report` JSON to `Workspace.tsx`, which announces the summary via `aria-live="polite"`.
