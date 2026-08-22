# Directory Structure

## Directory Layout

```text
src/
├── app/                    # Router, AppShell, service provider/context
├── components/             # Shared product components
│   └── ui/                 # Project-owned UI primitives
├── core/                   # Pure domain types, reducer, presets, pricing
├── features/
│   ├── arena/              # Arena page, result cards, browser orchestrator
│   ├── history/            # Local history list and detail
│   └── model-config/       # Configuration sheet and form
├── infrastructure/
│   ├── providers/          # SDK adapters and native Chat Completions adapter
│   ├── security/           # Endpoint normalization and policy
│   └── storage/            # IndexedDB database and repositories
├── lib/                    # Small UI-independent browser utilities
└── styles/                 # Tailwind entrypoint and semantic tokens
tests/
├── contract/               # Provider request/stream fixtures
├── e2e/                    # Chromium product and viewport flows
└── unit/                   # Core, storage, orchestration, and UI tests
```

## Module Rules

- Put pure state and serializable contracts in `core/`.
- Put code that coordinates UI, providers, and storage in `features/`. The canonical example is
  `src/features/arena/orchestrator.ts`.
- Put SDK-specific request/stream mapping in `infrastructure/providers/`.
- Put IndexedDB transactions behind repositories in `infrastructure/storage/`.
- Components obtain repositories and adapters through `useAppServices`; they do not instantiate
  infrastructure or compose provider payloads.
- Shared UI primitives stay small and project-owned. Do not import a second component system.

## Naming Conventions

- React component files and exported components use `PascalCase`.
- Non-component modules use lowercase kebab-case filenames.
- Repository classes end in `Repository`; provider implementations end in `Adapter`.
- Domain event names use lowercase snake case, such as `model_text_delta`.
- Tests mirror the behavior under test and use `.test.ts(x)` or `.spec.ts`.

## Wrong vs Correct

```ts
// Wrong: core now depends on SDK/storage implementations.
// src/core/arena/orchestrator.ts
import { HistoryRepository } from '@/infrastructure/storage/history-repository';

// Correct: cross-layer coordination lives in the feature layer.
// src/features/arena/orchestrator.ts
import type { HistoryRepository } from '@/infrastructure/storage/history-repository';
```

## Quality Check

- `rg -n "@/infrastructure" src/core` returns no matches.
- Provider adapters do not import repositories.
- No `api/`, server, Function, upload, or cloud persistence module exists.
