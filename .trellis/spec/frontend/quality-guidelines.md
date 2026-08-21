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
| Provider request/stream mapping | SDK contract fixture and header/body assertions |
| Cross-provider orchestration | concurrency/failure/retry unit test plus core E2E flow |
| UI interaction or regression | Testing Library or Playwright regression |
| Responsive/design change | Playwright checks at 375, 768, 1024, 1440, and 1536x1024 plus visual review |
| Static/deployment boundary | production build and `verify:dist` |

Coverage percentage is supporting evidence, not a substitute for acceptance-path assertions.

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
