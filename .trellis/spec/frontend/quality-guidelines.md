# Quality Guidelines

## Required Commands

Run from the repository root after a clean install:

```bash
npm ci
npm run typecheck
npm run lint
npm run test:coverage
npm run build
npm run verify:dist
npm run test:e2e
git diff --check
```

The build is valid only when `dist/` contains static HTML/CSS/JS and no Function, server directory,
source map, known test key, or credential-shaped `VITE_*` value.

## Forbidden Patterns

- `console.*`, `debugger`, committed test/provider credentials, or request logging.
- `@ts-ignore`, unbounded `any`, unchecked casts at storage/network boundaries, or lint suppressions.
- `dangerouslySetInnerHTML` or raw provider HTML/Markdown HTML.
- API keys in `.env`, Vercel variables, URLs, history, exports, errors, analytics, or build output.
- App APIs, Vercel Functions, image uploads, cloud databases, Blob storage, auth, or runtime CDNs.
- Automatic SDK retries; retries are explicit user attempts using the original snapshot.
- Real provider calls in unit, contract, E2E, or CI tests.

## Required Patterns

- Strict TypeScript plus Zod at mutable storage/form boundaries.
- Upstream GitNexus impact analysis before changing existing functions, classes, or methods.
- Regression tests for every fixed behavior defect.
- Provider behavior behind `VisionProviderAdapter`; storage behind repository classes.
- `maxRetries: 0`, browser mode explicitly enabled, and external `AbortSignal` for both SDKs.
- Official Vercel SPA rewrite `{ "source": "/(.*)", "destination": "/index.html" }`.
- Production source maps disabled and scripts/styles self-hosted.

## Testing Requirements

| Change | Minimum evidence |
| --- | --- |
| Pure reducer/formatter/schema | Focused Vitest unit test |
| IndexedDB behavior | fake-indexeddb repository test with persisted assertions |
| Provider request/stream mapping | Provider contract fixture and Header/body assertions |
| Cross-provider orchestration | concurrency/failure/retry unit test plus core E2E flow |
| UI interaction or regression | Testing Library or Playwright regression |
| Responsive/design change | Playwright checks at 375, 768, 1024, 1440, and 1536x1024 plus visual review |
| Static/deployment boundary | production build and `verify:dist` |

Coverage percentage is supporting evidence, not a substitute for acceptance-path assertions.

## Scenario: Parallel E2E with dynamically imported provider SDKs

### 1. Scope / Trigger

This applies when a provider SDK remains dynamically imported in production while Playwright runs
multiple first-load browser contexts against the Vite development server.

### 2. Signatures

```ts
// vite.config.ts
optimizeDeps: {
  include: ['openai', '@anthropic-ai/sdk'],
}
```

### 3. Contracts

- Production adapters continue to use dynamic `import()` so provider SDKs stay outside the main
  application chunk.
- Development pre-bundling includes every dynamically imported provider SDK used by parallel E2E.
- E2E provider requests remain locally intercepted; pre-bundling never authorizes real API calls.

### 4. Validation & Error Matrix

| Condition | Required result |
| --- | --- |
| Multiple workers load both SDKs for the first time | No stale Vite dependency hash or module-fetch failure |
| Production build runs | Provider SDKs remain separate chunks |
| Provider E2E runs | Every outbound model request is intercepted locally |

### 5. Good/Base/Bad Cases

- Good: six local workers can start OpenAI and Anthropic flows concurrently without refreshing the
  Vite dependency graph mid-request.
- Base: CI uses one worker and still consumes the same deterministic pre-bundle.
- Bad: reduce local workers to hide a first-load hash race while leaving dynamic SDK imports absent
  from `optimizeDeps.include`.

### 6. Tests Required

- Run the complete Playwright suite with the normal local worker count after a clean install.
- Assert both provider flows complete through intercepted SSE fixtures.
- Build production and confirm the SDK chunks remain separate from the application entry chunk.

### 7. Wrong vs Correct

```ts
// Wrong: the first concurrent requests make Vite optimize each SDK on demand.
export default defineConfig({ plugins: [react(), tailwindcss()] });

// Correct: development optimization is deterministic; production imports remain dynamic.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  optimizeDeps: { include: ['openai', '@anthropic-ai/sdk'] },
});
```

## Code Review Checklist

- The approved reference hierarchy and interaction states are preserved.
- No `core/` module imports React or infrastructure.
- Provider completion order cannot change card order.
- All terminal, error, cancellation, and missing-usage states remain explicit.
- Image bytes and API keys have not crossed a persistence, log, URL, or build boundary.
- Connection state is invalidated when credentials or the request contract changes.
- All controls remain keyboard reachable and interactive targets are at least 44px.
- User-owned unrelated changes, especially `.codex/`, remain untouched.

## Quality Check

No task is release-complete until local checks pass and the separately authorized Preview/Production
smoke tests pass. Local implementation completion must clearly state when push/deploy and real-key
smoke testing were not performed.
