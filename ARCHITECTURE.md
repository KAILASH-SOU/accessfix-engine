# AccessFix Architecture

AccessFix is structured in four strict layers with one-way dependencies so the core accessibility engine stays pure, fast, deterministic, and independently testable.

## Layered Dependency Graph

```mermaid
flowchart TB
    subgraph APP["src/app — Next.js App Router (UI + API Routes)"]
        UI["Workspace UI + Screen Reader Panel + SafePreview + /benchmark"]
        API["/api/analyze, /api/samples, /api/health, /api/fetch-url"]
    end

    subgraph SERVICES["src/services — Application Orchestration (DIP)"]
        FIXSVC["FixService (orchestrates AltTextProvider + Engine)"]
        AUDITSVC["AuditService (read-only analysis)"]
        ALTIF["AltTextProvider interface"]
    end

    subgraph INFRA["src/infra — Runtime Adapters & Guardrails"]
        HEUR["HeuristicAltTextProvider"]
        DEMO["CachedDemoAltTextProvider (DEMO_MODE)"]
        FETCH["SsrfSafeUrlFetcher"]
        RL["SlidingWindowRateLimiter (Clock interface)"]
        LOG["Redacting JSON Logger (never logs HTML)"]
        CFG["Zod Env Config"]
    end

    subgraph ENGINE["src/engine — Pure TypeScript (ZERO I/O, ESLint-enforced)"]
        PARSE["1. parse.ts (parse5 + exact sourceCodeLocation)"]
        CSS["css/ (css-tree resolver, color parser, WCAG contrast + binary search)"]
        A11Y["2. a11y-tree.ts + accname.ts (W3C AccName subset)"]
        RULES["3. rules/* (Rule interface, OCP)"]
        PATCH["4-5. patch.ts (offset merging, conflict rejection, minimal diff)"]
        VERIFY["6. verify.ts (re-parse, regression check, idempotency)"]
        SR["screen-reader.ts + sanitize.ts"]
    end

    UI --> API
    API --> FIXSVC
    API --> AUDITSVC
    API --> RL
    API --> LOG
    API --> FETCH
    API --> CFG
    FIXSVC --> ALTIF
    FIXSVC --> ENGINE
    AUDITSVC --> ENGINE
    HEUR -.implements.-> ALTIF
    DEMO -.implements.-> ALTIF
    PARSE --> CSS
    PARSE --> A11Y
    CSS --> RULES
    A11Y --> RULES
    RULES --> PATCH
    PATCH --> VERIFY
    VERIFY --> SR
```

## Architectural Boundaries (Enforced by ESLint)

1. **`src/engine/` is 100% pure TypeScript**: ESLint `no-restricted-imports` forbids `fs`, `http`, `https`, `@/infra/*`, `@/services/*`, and `@/app/*`. Given the same HTML string and options, `runEngine()` always returns the exact same `Report` with zero side effects.
2. **No `axe-core` or `jsdom` in `src/`**: ESLint strictly forbids importing `axe-core` or `jsdom` anywhere under `src/`. They exist solely inside `bench/run-bench.ts` as an independent cross-check.
3. **Stateless privacy by design**: No database, no session store, no cookies, and a redacting JSON logger (`src/infra/logger.ts`) that replaces `html`, `originalHtml`, `patchedHtml`, `snippet`, and auth fields with `[REDACTED]` if ever passed.
4. **Defense-in-depth preview sandboxing**: Untrusted user HTML is sanitized (`src/engine/sanitize.ts`) to strip `<script>`, `<iframe>`, `<object>`, `<embed>`, `<meta http-equiv="refresh">`, `on*` handlers, and `javascript:` URLs, AND mounted exclusively inside `<iframe sandbox="">` (no `allow-scripts`, no `allow-same-origin`).
