# Learn the Core — Algorithms, Edge Cases & 30 Interview Q&As

This guide breaks down the three hardest modules inside `src/engine/` so you can re-derive every step from scratch and defend every design choice in hackathon Q&A or SDE interviews.

---

## Module 1: Accessible Name Computation (`src/engine/accname.ts`)

### Plain-Language Steps
Assistive technologies (VoiceOver, NVDA, JAWS) do not just read visible text — they compute an element's **accessible name** following the W3C AccName 1.2 priority waterfall. AccessFix implements a deterministic, documented subset:

1. **`aria-labelledby` (highest priority)**: Split the attribute value on whitespace into IDs, look up each ID in `doc.byId`, collect its text (even if the referenced node is `aria-hidden="true"`, per W3C spec!), and join with spaces. Guard against cycles with a `visited` set.
2. **`aria-label`**: If non-empty after whitespace normalization, return it immediately.
3. **Native `<label for="id">`**: For labelable form controls (`input` except `hidden`, `select`, `textarea`, `button`, `meter`, `output`, `progress`), collect visible text from every `<label>` whose `for` matches the control's `id`.
4. **Wrapping ancestor `<label>`**: Walk up `el.parent` to find an enclosing `<label>` and collect its text while skipping nested form controls.
5. **`alt` attribute**: For `<img>` and `<input type="image">`, return the normalized `alt` text.
6. **`value` attribute**: For `<input type="submit|button|reset">`, return `value` (or browser default `"Submit"` / `"Reset"`).
7. **Name from content**: For elements whose role permits naming from descendants (`button`, `a`, `h1–h6`, `label`, `role="button|link|heading|..."`), recursively traverse child text nodes, embedded `<img alt>`, and `<svg aria-label>/<title>`, skipping `aria-hidden="true"`, `hidden`, `<script>`, and `<style>`.
8. **`title` fallback**: If nothing above produced a name, fall back to `title`.
9. **Never `placeholder`**: `placeholder` disappears on input and is NOT an accessible name; if only `placeholder` exists, return `{ name: '', source: 'none' }`.

### Pseudocode
```text
function computeAccessibleName(el, doc):
  if el has aria-labelledby:
    text = join(resolveRef(id, visited={el}) for id in split(el.aria-labelledby))
    if text != "": return (text, "aria-labelledby")

  if trim(el.aria-label) != "":
    return (trim(el.aria-label), "aria-label")

  if isLabelable(el):
    if el.id and doc.labelsByFor[el.id]:
      text = join(collectSubtreeText(lbl, skip=el) for lbl in labels)
      if text != "": return (text, "label-for")
    if ancestorLabel = closestAncestor(el, "label"):
      text = collectSubtreeText(ancestorLabel, skip=el)
      if text != "": return (text, "label-wrap")

  if el.tag == "img" or (el.tag == "input" and el.type == "image"):
    if trim(el.alt) != "": return (trim(el.alt), "alt")

  if el.tag == "input" and el.type in {"submit", "button", "reset"}:
    return (trim(el.value) or browserDefault(el.type), "value")

  if allowsNameFromContent(el):
    text = collectSubtreeText(el, ignoreAriaHidden=false)
    if text != "": return (text, "content")

  if trim(el.title) != "":
    return (trim(el.title), "title")

  return ("", "none")
```

### Edge Cases Handled
- **Self-reference cycle** (`<button id="x" aria-labelledby="x">Save</button>`): falls back to the element's own `aria-label` or subtree text instead of recursing infinitely.
- **Hidden `aria-labelledby` target**: `<span id="h" aria-hidden="true">Close</span><button aria-labelledby="h">×</button>` still resolves `"Close"` (matching W3C AccName 1.2 Step 2B).
- **Icon inside button**: `<button><span aria-hidden="true">★</span> Donate</button>` skips the decorative star and resolves `"Donate"`.
- **Image inside link**: `<a href="/"><img src="logo.png" alt="Home"></a>` propagates `"Home"` up to the link.
- **Duplicate IDs**: First ID in document order wins (matching `document.getElementById`).

### Deliberately NOT Covered (Honest Scope)
- CSS `::before` / `::after` generated content (requires full CSS layout engine).
- Shadow DOM / `<slot>` projection and live JS-injected ARIA attributes.
- Full `aria-describedby` computation (separate from accessible *name*).
- Nested `<input value="...">` embedded mid-sentence inside a `<label>`.
- `role="presentation"` / `role="none"` conflict resolution on focusable elements.

### 10 Interview Questions & Answers (AccName)
1. **Why isn't `placeholder` accepted as an accessible name?**
   Placeholders disappear the moment a user types, often fail contrast requirements, and are not reliably exposed as names across all screen readers; W3C AccName and WCAG treat them as hints, not labels.
2. **Why does `aria-labelledby` override `aria-label` and visible text?**
   Per W3C AccName 1.2, `aria-labelledby` is Step 2B and `aria-label` is Step 2C — explicit ID references let authors compose multi-part labels (e.g., row + column headers) that override shorter inline text.
3. **How do you prevent infinite recursion when `aria-labelledby` has cycles (`A → B → A` or `A → A`)?**
   We pass a `visited: Set<string>` of `nodePath`s down recursive traversals and handle direct self-reference explicitly by reading the element's own `aria-label` or subtree text without re-entering `aria-labelledby`.
4. **Why do you include `aria-hidden="true"` nodes when referenced by `aria-labelledby`, yet skip them during normal content traversal?**
   That is an explicit W3C AccName rule: authors frequently hide visually redundant label text with `aria-hidden` or CSS while still pointing `aria-labelledby` at its ID, whereas decorative icons inside a button should be ignored during normal content collection.
5. **What is the time complexity of `computeAccessibleName`?**
   $O(S)$ where $S$ is the size of the element's subtree plus referenced label subtrees, because `doc.byId` and `doc.labelsByFor` are pre-indexed in $O(N)$ once during `parseHtmlDocument`.
6. **How does an `<img alt="">` differ from an `<img>` with no `alt` attribute?**
   `alt=""` explicitly marks a decorative image (implicit `role="presentation"`), so screen readers skip it cleanly; a missing `alt` attribute is a critical barrier that causes screen readers to announce the filename or "unlabeled".
7. **Why do you skip `<select>` options when collecting text from a wrapping `<label>`?**
   Otherwise `<label>City <select><option>Pune</option><option>Delhi</option></select></label>` would concatenate every dropdown option into the control's name instead of `"City"`.
8. **Why return `{ name, source }` instead of just a string?**
   Returning `source` enables precise table-driven unit tests (`tests/engine/accname.test.ts`), clear debugging, and future lint rules (e.g., warning when only a weak `title` fallback exists).
9. **What happens if a `<button>` contains only an inline `<svg>`?**
   We check whether the `<svg>` has `aria-label` or a `<title>` child; if neither exists, the button resolves `""` (`source: "none"`) and `control-name` flags it.
10. **Why did you implement this subset yourself instead of importing an existing a11y library?**
    First, the project rules forbid embedding `axe-core` or a rules engine in runtime code. Second, our pure `parse5`-based implementation runs in ~1–3 ms with zero DOM/browser overhead and powers both `control-name` and the "What a screen reader hears" panel from one shared tree.

---

## Module 2: Color & Contrast Engine (`src/engine/css/colors.ts`, `contrast.ts`, `resolver.ts`)

### Plain-Language Steps
1. **Parse CSS rules (`buildCssIndex`)**: Walk every `<style>` element using `css-tree` and index simple selectors (`tag`, `.class`, `#id`, and compound combinations like `p.muted`) along with their `(id, class, tag)` specificity tuple and source order.
2. **Resolve effective colors (`resolveElementColors`)**:
   - **Foreground**: Walk from the target element up its ancestors. At each node, merge matching `<style>` rules (sorted by specificity then source order) and override with inline `style`. The first declared `color` wins; if none exists, default to browser black `#000000`.
   - **Background**: Walk up ancestors collecting declared `background-color` / `background` layers until an opaque layer (`alpha === 1`) is reached (or default white canvas `#ffffff`). Composite translucent layers bottom-up using Porter-Duff `source-over`: $C_{out} = \alpha C_{fg} + (1 - \alpha) C_{bg}$.
   - **Honesty abort**: If any relevant `color`, `background`, or `background-image` contains `var()`, `calc()`, `gradient()`, `url()`, or an unparseable token, immediately return `{ status: "unresolvable", reason }` so the rule reports **"could not determine"** — never guessing.
3. **Compute WCAG 2.x Contrast Ratio**:
   - Linearize each 8-bit sRGB channel $c \in [0, 1]$:
     $$c_{lin} = \begin{cases} c / 12.92 & c \le 0.03928 \\ ((c + 0.055) / 1.055)^{2.4} & c > 0.03928 \end{cases}$$
   - Relative luminance: $L = 0.2126 R_{lin} + 0.7152 G_{lin} + 0.0722 B_{lin}$.
   - Contrast ratio: $\text{CR} = \frac{\max(L_1, L_2) + 0.05}{\min(L_1, L_2) + 0.05}$.
   - Threshold: `4.5:1` for normal text, `3.0:1` for large text (`>= 24px` normal or `>= 18.66px` bold).
4. **Minimal-change Binary Search (`findClosestPassingColor`)**:
   - Convert foreground RGB to HSL `(H, S, L)`. Hold `H` and `S` fixed.
   - Because contrast is monotonic in lightness on either side of the background's luminance, run binary search (22 iterations) in **both** directions:
     - Darker: search `[0, L]` for the *highest* `L'` whose quantized 8-bit RGB reaches `requiredRatio`.
     - Lighter: search `[L, 1]` for the *lowest* `L'` whose quantized 8-bit RGB reaches `requiredRatio`.
   - Pick whichever passing candidate minimizes $|\Delta L|$ so the author's brand hue stays intact with the smallest visual change!

### Pseudocode
```text
function findClosestPassingColor(fg, bg, requiredRatio):
  (H, S, L) = rgbToHsl(compositeOver(fg, bg))
  candidates = []

  // Darker search: maximize L' in [0, L] s.t. contrast(hslToRgb(H, S, L'), bg) >= requiredRatio
  if contrast(hslToRgb(H, S, 0), bg) >= requiredRatio:
    lo = 0, hi = L
    repeat 22 times:
      mid = (lo + hi) / 2
      rgb = hslToRgb(H, S, mid)   // quantized 8-bit sRGB!
      if contrast(rgb, bg) >= requiredRatio: best = rgb; lo = mid
      else: hi = mid
    candidates.push((best, abs(L - lo)))

  // Lighter search: minimize L' in [L, 1] s.t. contrast(hslToRgb(H, S, L'), bg) >= requiredRatio
  if contrast(hslToRgb(H, S, 1), bg) >= requiredRatio:
    lo = L, hi = 1
    repeat 22 times:
      mid = (lo + hi) / 2
      rgb = hslToRgb(H, S, mid)
      if contrast(rgb, bg) >= requiredRatio: best = rgb; hi = mid
      else: lo = mid
    candidates.push((best, abs(hi - L)))

  return minBy(candidates, deltaL) or fallbackBlackOrWhite(bg, requiredRatio)
```

### Edge Cases Handled
- **8-bit quantization boundary**: Converting floating-point HSL to `#rrggbb` rounds channels; testing `contrastRatio` on the *quantized* 8-bit RGB inside the binary search guarantees the emitted hex never drops from `4.50` to `4.49` on re-parse!
- **Semi-transparent foreground or background**: `rgba(0, 0, 0, 0.3)` over `#ffffff` is alpha-composited before luminance is computed.
- **Dark backgrounds**: Low-contrast dark text on `#0f172a` automatically picks the *lighter* search direction instead of making text black.
- **Unresolvable backgrounds**: Gradients (`linear-gradient`), `background-image: url(...)`, and CSS variables (`var(--muted)`) abort immediately to `"could not determine"`.
- **Direct text only**: Checks only elements containing direct non-whitespace text nodes so wrapper `<div>`s aren't double-reported.

### Deliberately NOT Covered
- External linked `<link rel="stylesheet">` CSS files (COULD scope) and `@media` queries.
- Descendant/combinator/pseudo-class selectors (`.card > p`, `a:hover`) and `!important` cascade weighting.
- Positioned overlays (`position: absolute` text floating over an `<img>`) — static HTML without a layout engine cannot know pixel coordinates.
- APCA / WCAG 3 draft contrast (uses current WCAG 2.x standard).

### 10 Interview Questions & Answers (Color & Contrast)
1. **Why use binary search over HSL lightness instead of just changing low-contrast text to `#000000` or `#ffffff`?**
   Hardcoding black/white destroys a site's brand palette. Binary searching HSL lightness preserves the original hue and finds the smallest adjustment that crosses `4.5:1`, making site owners far more likely to accept the fix.
2. **Is WCAG contrast ratio strictly monotonic in HSL lightness $L$?**
   For fixed hue $H$, saturation $S$, and fixed background $B$, relative luminance $Y(L)$ increases monotonically with $L$. Contrast against $B$ decreases as $Y(L)$ approaches $Y(B)$ and increases monotonically as $Y(L)$ moves away from $Y(B)$ — which is why searching `[0, L]` (darker) and `[L, 1]` (lighter) separately is valid.
3. **Why 22 iterations of binary search?**
   $2^{-22} \approx 2.4 \times 10^{-7}$, which is orders of magnitude finer than 8-bit sRGB channel precision ($1/255 \approx 3.9 \times 10^{-3}$), while running in microseconds.
4. **What subtlety happens when converting the binary search result to `#rrggbb`?**
   Rounding R, G, B to integers can lower the contrast ratio from `4.501` to `4.49`. Evaluating `contrastRatio()` on the quantized 8-bit `hslToRgb()` output inside the loop guarantees the emitted hex passes on re-parse.
5. **Why does WCAG linearize sRGB channels before weighting R, G, B?**
   sRGB values are gamma-encoded (~2.2) for displays, whereas human luminance perception depends on physical light intensity (linear power), with green contributing ~71.5%, red ~21.3%, and blue ~7.2%.
6. **How do you handle `rgba()` backgrounds stacked across multiple ancestors?**
   We walk up the DOM collecting translucent layers until hitting an opaque ancestor (or default `#ffffff`), then fold top-down via Porter-Duff source-over compositing.
7. **Why return `"could not determine"` on `linear-gradient(...)` or `var(--color)` instead of approximating?**
   False positives destroy user trust. For a gradient or background image, static HTML cannot know which pixel sits behind which glyph, so reporting honestly is safer and more accurate.
8. **How do you decide between the `4.5:1` and `3.0:1` threshold?**
   WCAG defines large text as `>= 18pt` (`24px`) normal weight, or `>= 14pt` (`18.66px`) bold (`font-weight >= 700`). We resolve inherited `font-size` and `font-weight` (including default `h1`/`h2` sizing).
9. **What happens if a saturated hue (e.g., bright yellow) cannot reach `4.5:1` against a mid-gray background at any lightness with that saturation?**
   After both directional searches fail to find a passing color, we fall back to pure `#000000` or `#ffffff` — whichever achieves the required ratio (on `#808080`, `#000000` is `5.28:1`).
10. **Why use `css-tree` instead of regex to parse `<style>` blocks?**
    Regex breaks on CSS comments (`/* ... */`), multi-line rules, media blocks, quoted strings, and nested functions (`rgba(...)`). `css-tree` gives a spec-compliant AST with zero browser dependency.

---

## Module 3: Minimal Source Patching & Verification (`src/engine/patch.ts`, `verify.ts`)

### Plain-Language Steps
1. **Exact-offset edits**: Every rule creates `TextEdit` objects using character offsets directly from `parse5`'s `sourceCodeLocation` (`startTagSpan`, `endTagSpan`, `attrLocations`). We NEVER re-serialize the DOM, so comments, indentation, quote styles, and unrelated lines stay **byte-identical**.
2. **Priority ordering**: Sort planned fixes so `SAFE` fixes run before `SUGGESTED` fixes (preserving rule order within each tier).
3. **Atomic validation & smart merging (`applyPatches`)**:
   - Validate all edits of a fix together (so a 2-edit fix like `<h4>` + `</h4>` is all-or-nothing).
   - **Same-tag attribute insertions**: Multiple `insert-attr` edits targeting the exact same `startOffset` on the same element (e.g. `style="color: #595959"` and `aria-label="Close"`) merge cleanly into one single insertion (` style="color: #595959" aria-label="Close"`).
   - **Same-element style updates**: Multiple `update-style` edits targeting the same existing `style="..."` span merge at the CSS property level.
   - **Irreconcilable overlaps**: Any remaining overlapping span is rejected explicitly (`skippedFixIds`, `skippedEdits` with exact reason) rather than silently corrupting HTML.
4. **Descending application**: Sort concrete edits from **highest `startOffset` to lowest `startOffset`** and slice them into `originalHtml`. Because we edit right-to-left, earlier offsets never shift!
5. **Re-parse verification (`verifyPatch`)**:
   - Re-parse `patchedHtml` with `parse5`, rebuild `CssIndex` and `A11yTree`, and re-run every rule.
   - Compute `regressions`: any active violation in `after` that did not exist in `before` (accounting for path shifts if `landmark-main` inserted `<main>`).
   - Mark a fix **`VERIFIED`** *only* if its targeted violation is eliminated AND `regressions.length === 0`. Otherwise mark it `UNVERIFIED` or `SKIPPED_CONFLICT` honestly.
6. **Idempotency check**: Run `applyPatches` a second time on `patchedHtml` with the after-run's planned fixes; `isIdempotent` is `true` iff `0` edits apply and output is byte-identical.

### Pseudocode
```text
function applyPatches(html, plannedFixes):
  sort plannedFixes by (confidence == SAFE ? 0 : 1, originalIndex)
  for fix in plannedFixes:
    if any edit in fix conflicts with accepted spans/attrs/styles:
      record skipped(fix.id, reason)
      continue
    merge compatible insert-attr (same offset) and update-style (same span)
    accept all edits of fix atomically

  concreteEdits = materialize(acceptedSpans, mergedAttrInsertions, mergedStyleUpdates)
  sort concreteEdits descending by startOffset
  patched = html
  for (start, end, replacement) in concreteEdits:
    patched = patched[0..start] + replacement + patched[end..]
  return patched, unifiedDiff(html, patched)

function verifyPatch(beforeViolations, fixes, patchedHtml, rules):
  afterViolations, afterFixes = runRules(parse(patchedHtml), rules)
  regressions = afterViolations \ beforeViolations
  for fix in fixes:
    if skipped: status = SKIPPED_CONFLICT
    else if regressions non-empty or fix.violationId in afterViolations: status = UNVERIFIED
    else: status = VERIFIED
  secondPatched = applyPatches(patchedHtml, afterFixes)
  isIdempotent = (secondPatched == patchedHtml)
```

### Edge Cases Handled
- **Heading with BOTH skipped level and low contrast**: `heading-order` edits only the 2-character tag name (`h4` → `h2`), while `color-contrast` inserts `style="color: ..."` at `>` — their spans are strictly disjoint, so both apply and verify together!
- **Self-closing tags (`<img src="a.jpg" />`)**: `getAttrInsertOffset` detects `/>` and inserts cleanly before it (`<img src="a.jpg" alt="..." />`).
- **Removing `tabindex` cleanly**: Trims one leading space so `<button tabindex="4">` becomes `<button>` with no double space.
- **Large files in diff generation**: LCS diff runs in $O(M \cdot N)$ for normal pages and falls back to $O(M + N)$ line-aligned diff if $M \cdot N > 2.25 \times 10^6$ to prevent memory spikes.

### Deliberately NOT Covered
- Multi-file patching (e.g., editing an external `.css` file referenced by `<link>`).
- Semantic validation of human-written prose (verification proves the *machine-detectable* barrier is gone, not that `"Volunteers planting trees"` matches the actual pixels of the JPEG — which is why alt-text fixes stay clearly labeled `SUGGESTED · Review before publishing`).

### 10 Interview Questions & Answers (Patch + Verify)
1. **Why apply edits from highest `startOffset` to lowest instead of lowest to highest?**
   Editing at index 500 only shifts indices `> 500`, leaving every index `< 500` completely unchanged. Right-to-left application eliminates offset tracking drift and is $O(K \log K + N)$ simple.
2. **Why not just mutate the parsed AST and call `parse5.serialize(ast)`?**
   AST serialization reformats the entire file (reordering attributes, changing quotes, injecting implicit `<html>`/`<body>` tags, altering whitespace), creating massive noisy diffs that break developer trust. Exact-offset patching keeps unrelated lines byte-identical.
3. **How do you handle two fixes targeting the same HTML element (e.g., unnamed button that also has low contrast)?**
   Both emit `insert-attr` edits at the same start-tag closing offset with distinct `attrName`s (`style` and `aria-label`). `applyPatches` groups them by `(startOffset, targetNodePath)` and emits one merged insertion ` style="..." aria-label="..."`.
4. **Why validate all edits of a multi-edit fix atomically?**
   A fix like `heading-order` emits two edits (opening tag `<h4>` → `<h2>` and closing tag `</h4>` → `</h2>`). If one conflicted and the other applied, we would produce malformed mismatched HTML `<h2>...</h4>`. Atomic validation guarantees all-or-nothing.
5. **What is the difference between `SAFE` vs. `SUGGESTED` and `VERIFIED` vs. `UNVERIFIED`?**
   They are orthogonal axes! `SAFE`/`SUGGESTED` measures whether human judgment is needed on the *meaning* (e.g., alt wording is `SUGGESTED`; removing `tabindex="3"` is `SAFE`). `VERIFIED`/`UNVERIFIED` measures whether re-parsing proved the machine-detectable violation disappeared with zero regressions.
6. **How could a fix ever end up `UNVERIFIED`?**
   For instance, if an inline style fix is overridden by a `!important` rule in a `<style>` block, or if a structural edit inadvertently created a new violation, re-parsing catches it and reports `UNVERIFIED` honestly instead of hiding it.
7. **Why test and report idempotency explicitly?**
   Idempotency ($f(f(x)) = f(x)$) proves our fixes don't oscillate or emit duplicate attributes/tags on repeated runs — critical if a developer pastes an already-patched file back into AccessFix.
8. **How do you avoid false regression alarms when `landmark-main` wraps body children inside `<main>`?**
   Wrapping shifts child `nodePath`s from `html>body>p[0]` to `html>body>main>p[0]`. When `landmark-main` ran, `verifyPatch` normalizes away the inserted `>main>` segment before checking if a remaining violation existed prior to patching.
9. **What happens if `originalHtml` has syntax errors (unclosed tags)?**
   `parse5` implements the HTML5 error-recovery spec (the same algorithm browsers use) and still populates `sourceCodeLocation` on parsed tags; if an element lacks a real closing tag (`endTagSpan === null`), structural tag rules safely skip generating broken edits.
10. **What is the time complexity of the full 6-stage pipeline?**
    Parsing, tree building, rule checks, and descending patch application are linear $O(N + R \cdot E)$ in HTML size $N$, CSS rules $R$, and elements $E$. On our mutation corpus, the full analyze + patch + verify + idempotency loop averages **~1.7–3.3 ms per page**.
