# Research: Architecture and UI Options

> **Status update (2026-08-21):** The user has selected a Vercel-hosted pure frontend whose browser calls model endpoints directly. The desktop and hosted full-stack candidates in this document are retained only as decision history; the active recommendation is [static-frontend-architecture.md](static-frontend-architecture.md).

- Query: 为单图多模型视觉竞技场选择 MVP 技术路线，并把两张设计参考转成可实现的 UI 结构。
- Scope: internal repository evidence + first-party framework documentation
- Date: 2026-08-21

## Repository Findings

- 当前仓库没有产品源码、依赖清单、构建配置或测试运行器。
- 刷新后的 GitNexus 索引只识别到项目说明文件中的 8 个符号、6 条关系和 0 条执行流；不存在可复用业务架构。
- `.trellis/spec/frontend/` 与 `.trellis/spec/backend/` 仍是待填写模板，不能作为既有技术栈依据。
- 因此本项目是绿地 MVP，技术复杂度必须由产品运行边界、密钥安全和历史策略驱动。

## Architecture Decision Drivers

1. 供应商 API Key 必须留在受控进程中，不能进入渲染页面、浏览器持久化或日志。
2. OpenAI Responses 与 Anthropic Messages 的流事件和 usage 合同不同，需要统一适配器边界。
3. 同一轮中的模型要并发执行且互不连坐；取消、超时、重试和计时必须按模型隔离。
4. 自定义 Base URL 在远程服务端会形成 SSRF 风险；在用户本机进程中风险边界明显更小。
5. MVP 明确不做账号与认证，因此不能把无保护的服务部署为公网多人应用。
6. 历史数据规模小、以本机单用户读写为主，SQLite 的单文件、零配置、事务语义与该形态匹配。

## Candidate A: Local Electron Desktop App

### Shape

- Renderer: React + TypeScript + Vite + Tailwind CSS + shadcn/ui primitives.
- Main process: TypeScript application services, provider adapters, orchestration, persistence and secret access.
- Contracts: typed IPC allowlist; renderer receives only masked credential metadata and normalized run events.
- Persistence: SQLite for model metadata, runs, results, usage and evaluations; encrypted API Key blob stored separately or in SQLite after `safeStorage` encryption.

### Advantages

- One TypeScript language across UI and orchestration; official provider TypeScript SDKs and SSE streams are straightforward to integrate.
- Electron `safeStorage` exposes OS-backed cryptography from the privileged main process.
- Chromium rendering is consistent across macOS and Windows, which lowers UI and streaming-text QA variance.
- Main/renderer separation maps naturally to the required secret boundary.

### Costs and Guardrails

- Larger binary and memory footprint because Chromium ships with the app.
- Renderer must keep Node integration off, enable context isolation and sandboxing, use a restrictive CSP, validate every IPC sender and expose only narrow preload methods.
- On Linux, `safeStorage` can fall back to `basic_text`; the app must detect this and refuse persistent secret storage rather than silently weakening encryption.
- Native SQLite packaging must be validated for every target OS/architecture.

### Fit

- Best default when the user chooses a persistent, local, single-user desktop MVP and delivery speed is more important than minimum installer size.

## Candidate B: Tauri 2 Desktop App

### Shape

- Frontend: React + TypeScript + Vite with the same UI layer as Candidate A.
- Backend: Rust commands, provider adapters and streaming channels; SQLite through Rust/sqlx or the official SQL plugin; secrets through Stronghold plus an explicit unlock/key-derivation policy.

### Advantages

- Uses the system webview and can produce much smaller binaries than Electron.
- Tauri capability permissions and Rust's type/memory safety provide a strong privileged boundary.
- Official Stronghold and SQL plugins cover encrypted secret storage and embedded persistence primitives.

### Costs and Guardrails

- Two-language codebase and more complex adapter/SSE implementation; provider examples and SDK ergonomics are strongest in TypeScript.
- Stronghold still needs a secure vault password/key-derivation design. A hard-coded password is prohibited; without an app login, the unlock UX or OS-keychain bootstrap must be explicitly designed.
- System-webview differences increase cross-platform UI QA.

### Fit

- Prefer only if small installer/runtime footprint or Rust is an explicit product/maintainability priority.

## Candidate C: Local or Hosted Next.js App

### Shape

- React/Next.js full-stack Node process; route handlers stream normalized events; SQLite for a local single-process deployment or a server database for hosted deployment.

### Advantages

- Lowest framework count for a browser experience; self-hosted Next.js supports streaming responses.
- Easiest future path to remote team access.

### Costs and Guardrails

- A local browser app still needs a separate OS-secret integration and lifecycle/packaging story.
- Hosted use is incompatible with the current no-auth MVP: it would require authentication, tenant isolation, managed secret storage, rate limits and strict outbound URL controls.
- Reverse proxies and load balancers must be configured not to buffer streams.

### Fit

- Prefer for a session-only developer tool or when remote authenticated use is deliberately brought into scope.

## Provisional Recommendation

If the product decision is **local single-user + persistent configuration/history**, use Candidate A for the MVP:

- Electron main/renderer process boundary
- React + TypeScript + Vite renderer
- Tailwind CSS design tokens with selected shadcn/ui primitives (copy-owned components, not a second visual system)
- SQLite repositories in the main process
- `safeStorage`-encrypted provider secrets with fail-closed capability checks
- OpenAI and Anthropic adapters behind one `VisionProviderAdapter`
- Typed IPC events for per-model streaming and cancellation

Keep domain/application code independent of Electron types so the backend boundary can later be exposed through HTTP if a hosted edition becomes a real requirement.

If the product instead chooses **session-only local browser use**, remove desktop packaging, SQLite history and persistent secrets, and use a local Next.js Node process with in-memory credentials. If it chooses **remote access**, stop and re-plan authentication, secret management, SSRF defense and multi-user data isolation before implementation.

## Proposed Source Tree for Candidate A

```text
src/
├── main/
│   ├── bootstrap/                 # Electron lifecycle, window and CSP
│   ├── ipc/                       # validated request/event handlers
│   ├── application/               # use cases and arena orchestrator
│   ├── domain/                    # provider-neutral entities and state machines
│   └── infrastructure/
│       ├── providers/
│       │   ├── openai/
│       │   └── anthropic/
│       ├── persistence/sqlite/
│       └── security/              # safeStorage credential repository
├── preload/                       # minimal contextBridge allowlist
├── renderer/
│   ├── app/                       # shell, routes and providers
│   ├── features/
│   │   ├── arena/
│   │   ├── model-config/
│   │   └── history/
│   ├── components/ui/             # owned primitives
│   ├── styles/                    # semantic tokens and global CSS
│   └── lib/                       # renderer-only utilities
└── shared/
    ├── contracts/                 # IPC schemas and DTOs
    └── types/
tests/
├── unit/
├── integration/                   # adapters, repositories and IPC
├── contract/                      # provider fixtures and event normalization
└── e2e/                           # packaged renderer flows
```

Dependency direction: `renderer -> shared contracts <- main`; domain and application layers do not import Electron, React, SQLite or provider SDK types.

## Proposed Runtime Flow

1. Renderer validates count/type/size and decodes the preview; the main process re-validates magic bytes and hard limits.
2. Renderer sends one `StartArenaRun` command containing image bytes, prompt, selected internal model IDs and output limit.
3. Orchestrator creates a run snapshot, resolves active model configurations and loads each credential inside the main process.
4. One abortable task per model calls the matching adapter concurrently; a failure produces a terminal event only for that model.
5. Each adapter maps provider SSE to `started | text_delta | usage | completed | failed` events.
6. Main process measures first textual delta and terminal time, sanitizes errors, then sends normalized typed events to the renderer.
7. Renderer reduces events into independent result-card state machines without reordering cards.
8. On completion, the main process stores text/usage/latency/config snapshots and evaluation metadata according to the approved retention policy.

## UI Evidence and Corrections

### Reference Layout

- `arena-main.png`: 1536×1024 desktop composition with a top bar, left upload panel, right run configuration, and a three-column comparison grid.
- `arena-api-config.png`: right-side configuration sheet over the comparison page, with provider/base URL/key/model fields, connection test and save feedback.

### Required Corrections

- Remove the avatar/personal menu because the MVP has no user or login concept; retain only History and Model Access actions.
- Do not reproduce automatic red/yellow field highlights from the mockup unless a ground-truth comparison feature is later approved. MVP quality feedback is explicit user input only.
- Do not hard-code `¥` cost. Render currency, price version and `estimated` label only when reliable pricing metadata exists; otherwise show `Unavailable`.
- Model configuration cannot use one tab per model indefinitely. Use a searchable model list plus detail form inside the sheet; tabs are acceptable only as a three-item visual prototype.

## UI Component and State Plan

```text
AppShell
├── TopBar (product, History, Model Access)
└── ArenaPage
    ├── InputWorkspace
    │   ├── ImageDropzone / ImagePreview
    │   └── RunConfigurator
    │       ├── ModelMultiSelect
    │       ├── SharedPromptField
    │       └── StartRunButton
    ├── RunSummary (selected/running/succeeded/failed counts)
    └── ResultComparisonGrid
        └── ResultCard[]
            ├── ModelHeader + StatusBadge
            ├── MetricStrip
            ├── StreamingOutput
            ├── ErrorActions / Retry
            └── EvaluationBar

ModelConfigSheet
├── ModelList
└── ModelEditorForm
    ├── ProviderSelect
    ├── DisplayName / BaseURL / ModelID
    ├── SecretInput
    ├── VisionCapabilitySwitch
    ├── TestConnectionAction
    └── Save / Disable / Delete actions
```

Per-card states: `idle -> queued -> connecting -> streaming -> succeeded | failed | timed_out | cancelled`; retry creates a new attempt while preserving the original run identity and card position.

## UI Implementation Rules

- Keep the approved light, high-contrast direction. Suggested semantic baseline: background `#F8FAFC`, surface `#FFFFFF`, foreground `#0F172A`, primary `#2563EB`, border `#E2E8F0`, success `#15803D`, warning `#B45309`, destructive `#DC2626`.
- Use a system Chinese UI stack (`Inter`, `PingFang SC`, `Microsoft YaHei`, sans-serif) and tabular numerals for latency/token/cost values; do not add a large remote font dependency to the desktop MVP.
- Desktop comparison uses stable columns with a minimum card width around 360 px and horizontal overflow when needed; model order never changes when completion order differs.
- Under 1024 px, use a full-height/full-width configuration sheet and either horizontal snap cards or a single-column list with a sticky model switcher; do not squeeze three unreadable columns.
- Keep each result header/metric strip aligned; long output scrolls inside the content region or expands deliberately instead of stretching only one row unpredictably.
- All fields have persistent labels and blur-time validation. Buttons expose idle/loading/success/error/disabled states.
- Interactive targets are at least 44×44 px, focus rings are visible, status is never color-only, streamed updates use a throttled `aria-live` summary, and reduced-motion preferences are respected.
- Visually verify at 375, 768, 1024, 1440 and the 1536×1024 reference size.

## Primary References

- Tauri overview and project structure: https://v2.tauri.app/start/ and https://v2.tauri.app/start/project-structure/
- Tauri Stronghold and feature support: https://v2.tauri.app/plugin/stronghold/ and https://v2.tauri.app/plugin/
- Electron `safeStorage`: https://www.electronjs.org/docs/latest/api/safe-storage
- Electron security checklist and sandboxing: https://www.electronjs.org/docs/latest/tutorial/security and https://www.electronjs.org/docs/latest/tutorial/sandbox
- Next.js self-hosting and streaming: https://nextjs.org/docs/app/guides/self-hosting
- SQLite characteristics: https://sqlite.org/about.html and https://www.sqlite.org/serverless.html
- Vite production model: https://vite.dev/guide/build
- shadcn/ui Vite setup: https://ui.shadcn.com/docs/installation/vite

## Caveats / Not Found

- No product code exists, so directory boundaries and dependency rules are proposed rather than extracted conventions.
- Target operating systems and delivery format are not yet approved.
- API Key persistence/unlock semantics and history retention are still product-owned decisions.
- Recognition focus (document extraction versus general vision) is not yet approved and still affects the default prompt and evaluation UX.
