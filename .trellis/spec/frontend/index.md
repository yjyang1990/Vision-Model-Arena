# Frontend Development Guidelines

## Overview

Vision Model Arena is a browser-only Vite, React, and TypeScript SPA. Vercel serves the static
`dist/` output; image processing, provider calls, model configuration, and history all run in the
browser. There is no application backend.

## Guidelines Index

| Guide | Description | Status |
| --- | --- | --- |
| [Directory Structure](./directory-structure.md) | Layer boundaries and module placement | Active |
| [Component Guidelines](./component-guidelines.md) | Reference-led UI, props, and accessibility | Active |
| [Hook Guidelines](./hook-guidelines.md) | Context and effect conventions | Active |
| [State Management](./state-management.md) | Arena, provider, and IndexedDB contracts | Active |
| [Quality Guidelines](./quality-guidelines.md) | Required checks and forbidden patterns | Active |
| [Type Safety](./type-safety.md) | Strict TypeScript, Zod, and secret-safe projections | Active |

## Architecture Boundary

```text
app/features -> core contracts <- infrastructure
app/features -> components/ui
features/arena/orchestrator -> core + infrastructure
```

- `core/` stays independent of React, IndexedDB, and provider SDKs.
- Cross-layer browser orchestration belongs in `features/`, not `core/`.
- Provider adapters never read IndexedDB; repositories never call provider endpoints.
- API keys may exist in `modelConfigs` and outbound provider headers only. They must not enter run
  snapshots, history, exports, URLs, logs, build variables, or static assets.

## Quality Check

Read every guide linked above for changes that touch its area. Before handoff, run the commands in
[Quality Guidelines](./quality-guidelines.md), verify the reference layouts at all supported
viewports, and audit the production `dist/` with `npm run verify:dist`.
