# Technical Decisions

Every major architectural choice and every dependency is justified here alongside the alternatives we rejected.

## 1. Stack & Architecture

| Decision | Choice | Alternatives Considered | Why |
| :--- | :--- | :--- | :--- |
| Language & Runtime | TypeScript (strict) everywhere, Node 20 | Python + FastAPI + React | One language across engine, API, UI, and tests eliminates serialization drift and speeds up iteration under hackathon time pressure. |
| Web Framework | Next.js 15 (App Router) | Vite + Express, Remix | Full-stack TypeScript routes + SSR `/benchmark` page + zero-config Vercel free tier deployment. |
| HTML Parser | `parse5` (with `sourceCodeLocationInfo: true`) | `cheerio`, `jsdom`, regex | `parse5` is a spec-compliant WHATWG HTML parser that returns exact character offsets for every tag and attribute, enabling byte-identical minimal source patches without re-serializing the entire DOM. |
| CSS Parser | `css-tree` | `postcss`, regex | `css-tree` builds a W3C-spec CSS AST with zero DOM dependency and cleanly parses `<style>` blocks, selectors, and declarations without brittle regexes. |
| Persistence | **None** (stateless, zero DB) | Postgres / SQLite / Supabase | Privacy feature: users paste NGO/club/business HTML that may contain unpublished drafts. Zero DB means zero data retention risk, zero infra failure modes, and faster deploys. |
| Engine Isolation | Pure `src/engine/` with zero I/O (enforced by ESLint `no-restricted-imports`) | Coupled service/API logic | Keeps the five hard parts deterministic, fast, and trivially unit-testable with table-driven Vitest suites. |
| Rule Extensibility | `Rule` interface + registry (`src/engine/rules/`) | Monolithic `analyze()` switch | Open/Closed Principle: each rule lives in its own small file and can be tested, enabled, or added independently. |
| Validation | `zod` | Manual `typeof` checks | Single source of truth for API request validation and environment variable parsing with clear error messages. |
| Styling | Tailwind CSS v4 + CSS custom properties | Material UI, Chakra UI | Full control over semantic HTML, high-contrast color tokens (≥4.5:1), focus rings, and zero heavy component runtime. |
| Rate Limiting | In-memory sliding window (behind `Clock` interface) | Redis / Upstash | Zero external service dependencies on a zero-budget hackathon tier; injectable `Clock` makes tests deterministic. Trade-off: per-instance on serverless. |
| Benchmark Cross-Check | `axe-core` + `jsdom` (devDependencies ONLY, restricted to `bench/` by ESLint) | No external check, or embedding `axe-core` | Embedding `axe-core` in runtime violates project rules and hides our engineering; running it *only* in `bench/` gives an honest, independent agreement metric. |

## 2. Dependency Justification (One Line Each)

### Runtime Dependencies
- `next`: Full-stack React App Router framework with API routes and zero-config Vercel deployment.
- `react`, `react-dom`: Component rendering library required by Next.js.
- `parse5`: WHATWG-compliant HTML5 parser exposing exact source character offsets for minimal patching.
- `css-tree`: W3C-spec CSS AST parser for deterministic `<style>` and inline declaration resolution.
- `zod`: Runtime schema validation for API request payloads and environment configuration.
- `lucide-react`: Crisp, lightweight SVG icons (always marked `aria-hidden="true"` alongside visible labels).

### Development Dependencies
- `typescript`, `@types/node`, `@types/react`, `@types/react-dom`, `@types/css-tree`: Strict static typing across the codebase.
- `tailwindcss`, `@tailwindcss/postcss`: Utility-first CSS with high-contrast custom tokens and `prefers-reduced-motion` support.
- `eslint`, `eslint-config-next`, `prettier`: Automated code quality, formatting, and architectural boundary enforcement.
- `vitest`: Fast native-ESM TypeScript test runner for engine unit tests and API integration tests.
- `@playwright/test`: End-to-end browser smoke testing of the core user flow.
- `tsx`: Executes TypeScript benchmark scripts cleanly without a separate build step.
- `axe-core`, `jsdom`, `@types/jsdom`: Used **exclusively** inside `bench/run-bench.ts` as an independent cross-check; forbidden in `src/` via ESLint.
