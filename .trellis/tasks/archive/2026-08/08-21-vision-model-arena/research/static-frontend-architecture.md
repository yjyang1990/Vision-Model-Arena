# Research: Pure Static Frontend Architecture, Runtime and UI Plan

- Decision: browser-direct model calls with inline Base64 images
- Hosting: Vercel Hobby static deployment from the user's personal GitHub repository
- Status: all MVP architecture decisions confirmed; ready for final planning review
- Date: 2026-08-21
- Supersedes: the full-stack recommendation in `vercel-architecture.md`

## 1. Outcome

Build a static single-page application. Vercel serves HTML, CSS and JavaScript only; the browser reads the image, encodes it once, and sends it directly to every configured model endpoint.

| Layer | Selection | Reason |
| --- | --- | --- |
| Build | Vite + React + TypeScript | Small static deployment, no accidental server runtime, fast local development |
| UI | Tailwind CSS + selected copy-owned shadcn/ui primitives | Accessible building blocks while keeping the visual system under project control |
| Validation | Zod | One schema source for forms, saved metadata and provider event normalization |
| Provider integration | Application-owned OpenAI Responses and Anthropic Messages adapters; official browser-capable SDKs or native `fetch` behind the same contract | Preserves native protocol behavior and normalized application state without adding a server |
| Request orchestration | Browser `fetch`, streams, `AbortController`, `Promise.allSettled`, `performance.now()` | Independent concurrency, cancellation, failure isolation and client-observed timing |
| Local metadata/history | IndexedDB through a thin repository wrapper | Structured local persistence without any remote service |
| Runtime credentials | Plaintext API Key fields in IndexedDB model records | Matches the user's simplicity preference; no vault, password, unlock flow or extra warning UI |
| Hosting | Vercel Hobby static assets | Works on the free personal/non-commercial plan with GitHub Production and Preview deploys |
| Tests | Vitest + React Testing Library + Playwright network fixtures | Provider contracts, reducer state, storage safety, responsive UI and direct-request behavior |

Do not use Next.js, Route Handlers, Vercel Functions, AI Gateway, Neon, Blob, Drizzle, authentication or a second backend repository. They solve problems the confirmed browser-direct product no longer has.

## 2. Boundary and Data Topology

```text
Vercel static CDN
  └─ serves HTML/CSS/JS (contains no API Key)

User browser
  ├─ File/Object URL preview (memory only)
  ├─ Base64 run snapshot (memory only)
  ├─ model metadata + plaintext API Keys (IndexedDB)
  ├─ text history (IndexedDB)
  └─ concurrent HTTPS requests
       ├─ OpenAI Responses endpoint
       ├─ Anthropic Messages endpoint
       └─ CORS-capable compatible endpoints
```

The image is not sent to an application server. It is still disclosed to each selected model provider, because Base64 is an encoding of the image rather than encryption or local inference.

There is no server-side SSRF boundary in this topology. The replacement risks are:

- a mistyped or malicious Base URL receiving the API Key;
- page scripts, extensions, DevTools or browser-profile access reading persisted API Keys;
- CORS blocking a valid endpoint;
- Base64 and concurrent request copies increasing browser memory and upload traffic;
- local history being device/browser-specific and not recoverable after site-data deletion.

## 3. Browser Runtime Logic

### 3.1 Bootstrap and local repositories

1. Load complete model configurations, prompt presets and historical text results from versioned IndexedDB stores scoped to the current Origin.
2. Run schema migrations transactionally; a migration failure leaves the previous store readable and shows a recovery action.
3. Restore API Keys directly with their model records; there is no vault, password, cryptography or unlock state.
4. A prior connection result may be shown as historical metadata, but a real run still uses the currently stored Key and surfaces any new provider failure.
5. Production and each Vercel Preview URL have different Origins and IndexedDB databases. They never silently copy configurations between one another.

### 3.2 Image preparation

1. Validate extension only as a hint, then verify MIME, magic bytes, source size and `createImageBitmap`/image decode success.
2. Accept JPEG, PNG and WebP up to 5 MB; reject animated or unsupported formats before any model request.
3. Keep the original `File` plus an Object URL for preview. Revoke old Object URLs immediately after replacement/removal.
4. At run start, convert the file once to a Base64 run snapshot. Retain both:
   - `data:<media-type>;base64,...` for OpenAI `input_image.image_url`;
   - the payload without the prefix plus `media_type` for Anthropic image `source`.
5. Freeze the snapshot for the run and release it after all attempts finish or the run is cleared. A retry keeps the same in-memory snapshot while the page remains open.

Base64 expands data by roughly one third. A 5 MB source can become about 6.7 MB before JSON overhead, and N selected models create N uploads to provider endpoints. The UI should show this expected transfer rather than pretending the image is cost-free because it is not staged on Vercel.

### 3.3 Model configuration and connection testing

1. Persist internal ID, provider, display name, HTTPS Base URL, model ID, API Key, vision flag, enabled state and test metadata in one ordinary IndexedDB model record.
2. The API Key field is plaintext by explicit product choice. Keep it out of logs, URLs, history snapshots and exports even though the settings form can load it for masked display/editing.
3. Parse the Base URL with `URL`, normalize the Origin, reject embedded credentials and non-HTTPS deployed endpoints, and show the exact Origin receiving the key.
4. Changing Origin invalidates the key and connection state before saving. Path-only changes still require a new connection test.
5. “测试连接” sends a tiny bundled local image plus a short deterministic prompt through the same adapter and streaming path used by real runs. It does not rely on `/models`, because that does not prove vision or Messages/Responses compatibility.
6. Classify explicit provider CORS rejection as `cors_blocked`; classify no-Response browser failures as `cors_or_network`; keep `connected`, `invalid_key`, `protocol_mismatch`, `model_unavailable`, `rate_limited` and `timeout` distinct.

### 3.4 Arena execution

1. Validate one image, a non-empty final prompt, at least two enabled vision models, a stored API Key for each and a successful connection test.
2. Capture an immutable `ArenaRunSnapshot`: image Data URL/payload, media type, prompt/preset version, ordered model metadata and output limit. Secrets are referenced by model ID but never copied into persisted snapshots.
3. Create one result-card state machine and one `AbortController` per model.
4. Launch all adapter streams in the same browser task turn and settle them independently with `Promise.allSettled`.
5. Normalize provider events into:

```text
model_started
model_text_delta
model_usage
model_completed | model_failed | model_timed_out | model_cancelled
```

6. Record start with `performance.now()`, TTFT at the first meaningful text delta, and total time at the terminal event. Label both as client-observed.
7. Throttle React text rendering while appending all raw deltas to a non-lossy buffer.
8. Persist the non-secret history projection when a run settles, then delete records beyond the newest 100 in the same repository operation. The source image and Base64 are discarded.
9. A single-card retry creates another in-memory attempt using the same run snapshot, key reference and model position.

### 3.5 Provider adapters

```ts
interface VisionProviderAdapter {
  testConnection(input: ConnectionInput, signal: AbortSignal): Promise<ConnectionResult>;
  stream(input: VisionRunInput, signal: AbortSignal): AsyncIterable<NormalizedModelEvent>;
}
```

OpenAI adapter:

- `POST {baseURL}/responses` after a canonical `/v1` base normalization;
- Bearer API Key;
- `input_image.image_url` receives the shared Data URL;
- parse Responses text delta, completion, error and usage events;
- disable SDK automatic retries so fairness and timings are explicit.

Anthropic adapter:

- `POST {baseURL}/v1/messages` after canonical normalization;
- `x-api-key`, `anthropic-version`, content type, and the browser-direct access Header required by the native endpoint;
- image block before the text block, using shared Base64 payload and media type;
- parse message/content-block SSE events and cumulative usage correctly;
- disable SDK automatic retries.

Application code owns timeouts, retries, error labels and run state. Adapters own only protocol construction and event normalization. No SDK object or raw request is logged because it can contain credentials.

## 4. Credential and Endpoint Safety

### 4.1 Confirmed plaintext persistence boundary

The user explicitly selected the simplest personal-use behavior: save API Keys as plaintext fields in the same IndexedDB records as their model configurations and restore them automatically. There is no Web Crypto envelope, vault key, passphrase, lock screen or recovery flow.

The application can still guarantee that keys are absent from Git, Vercel configuration, build artifacts, URLs, run history, exports and application logs. It cannot protect IndexedDB keys from JavaScript executing under the same Origin, extensions with page access, DevTools, malware, browser-profile extraction or another person controlling the device.

Required implementation guardrails within that accepted boundary:

- do not add persistent trusted-device/plaintext warnings to the UI; keep the risk boundary in technical documentation and tests;
- bind one saved key to one model configuration and show the exact destination Origin;
- changing Origin deletes the saved key before any request and requires re-entry;
- deleting a model or choosing “清除本地配置” deletes the corresponding key after explicit confirmation;
- never serialize a full model record into logs, errors, analytics, run/history snapshots, clipboard or JSON export;
- redirect following is disabled where the adapter permits it; any redirect is treated as an endpoint error;
- no automatic retries, background refreshes or telemetry may use a key unexpectedly.

If the product later moves beyond the user's own trusted device, plaintext persistence becomes invalid and the credential architecture must be revisited before release.

### 4.2 CORS compatibility

A valid key and protocol are insufficient. The endpoint must answer the browser preflight for the deployed Vercel Origin and allow the required authentication/version/content-type Headers plus streamed `POST` responses.

- OpenAI and Anthropic official SDKs expose explicit browser-risk switches, but do not remove the key-exposure warning.
- Anthropic organization settings can independently reject CORS browser requests.
- Compatible gateways often omit CORS headers or reject the Anthropic browser-direct Header.
- The app reports `cors_blocked` only when the provider explicitly says so. A browser `TypeError` without a Response becomes `cors_or_network`, because frontend code cannot reliably distinguish preflight rejection from DNS/offline failures. It never tells the user to disable browser security.
- No frontend-only code can repair missing server CORS headers. Supporting such an endpoint would require a proxy or desktop runtime and therefore a new architecture decision.

### 4.3 Static security headers

Use Vercel static headers for `Content-Security-Policy`, `Referrer-Policy`, `X-Content-Type-Options`, frame restrictions and a restrictive permissions policy. Because the product allows runtime custom HTTPS Origins, `connect-src` cannot be an exact build-time list; keep `script-src` self-only, load no third-party scripts, allow only HTTPS connections, and require explicit Origin confirmation in product UI.

Additional guardrails:

- no analytics, tag managers, ads, remote fonts/scripts or runtime CDN imports;
- no raw HTML rendering of provider output; render as escaped text/controlled Markdown without HTML;
- Trusted Types where supported and dependency lockfile/audit checks;
- production Source Maps off by default;
- clipboard copying only on explicit user action;
- clear file Object URLs and large Base64 strings promptly.

## 5. Local Data Model

```text
model_configs
  id, provider, display_name, base_url, origin, model_id, api_key,
  supports_vision, enabled, last_test_status, last_tested_at,
  created_at, updated_at

arena_runs
  id, prompt, prompt_preset_id, prompt_preset_version,
  image_fingerprint, original_image_retained=false,
  status, selected_model_count, created_at, completed_at

arena_results
  id, run_id, model_config_id(nullable), model_snapshot,
  ordinal, attempt_no, status, output_text, error_code,
  ttft_ms, total_ms, input_tokens, output_tokens,
  estimated_cost_minor, currency, pricing_version

evaluations
  result_id, verdict(accurate|omission|null), note(nullable), updated_at
```

`api_key` is deliberately plaintext in `model_configs`; image bytes remain absent. Historical snapshots copy only non-secret model fields so later edits/deletion do not rewrite history or leak the Key. IndexedDB repositories expose schema-version migrations and `exportNonSecretHistory`/`clearHistory`; API Keys are never exported.

`arena_runs` retention is count-based rather than date-based: retain the newest 100 runs by `(created_at, id)`, delete older runs and their dependent results/evaluations transactionally after each insert, and run the same prune operation once after startup migrations. Manual history clearing deletes run/result/evaluation stores while preserving `model_configs`.

## 6. Proposed Project Structure

```text
src/
├── app/
│   ├── App.tsx
│   ├── router.tsx
│   └── providers.tsx
├── features/
│   ├── arena/
│   │   ├── components/
│   │   ├── hooks/use-arena-run.ts
│   │   ├── state/arena-reducer.ts
│   │   └── contracts.ts
│   ├── model-config/
│   │   ├── components/
│   │   ├── model-config.schema.ts
│   │   └── use-connection-test.ts
│   └── history/
│       ├── components/
│       └── history.repository.ts
├── core/
│   ├── arena/
│   │   ├── orchestrator.ts
│   │   ├── run-snapshot.ts
│   │   └── normalized-events.ts
│   └── pricing/
├── infrastructure/
│   ├── providers/
│   │   ├── adapter.ts
│   │   ├── openai-responses.adapter.ts
│   │   └── anthropic-messages.adapter.ts
│   ├── storage/
│   │   ├── database.ts
│   │   ├── migrations.ts
│   │   └── repositories/
│   └── security/
│       └── endpoint-origin-policy.ts
├── components/
│   ├── ui/
│   └── app-shell/
├── lib/
│   ├── image-to-base64.ts
│   ├── image-validation.ts
│   └── timing.ts
├── styles/
│   ├── tokens.css
│   └── globals.css
└── test/
    ├── fixtures/providers/
    └── factories/
tests/
├── unit/
├── contract/
└── e2e/
```

Dependency direction:

```text
app/features -> core <- infrastructure
      |          ^
      v          |
 components   normalized contracts
```

The core must not import React, IndexedDB or provider SDK types. Provider adapters cannot access IndexedDB directly. The orchestration layer loads a selected model record, passes its Key directly to the adapter and never copies it into the persisted run snapshot.

## 7. UI Implementation Plan

### Main arena

```text
AppShell
├── TopBar
│   ├── Product mark
│   ├── History (“仅此浏览器”)
│   └── Model settings
└── ArenaWorkspace
    ├── InputPanel
    │   ├── ImageDropzone / Preview / Replace / Remove
    │   ├── PromptPresetSelect
    │   ├── SharedPromptField
    │   └── ModelMultiSelect
    ├── RunToolbar
    │   ├── selected/running/succeeded/failed summary
    │   ├── expected upload size hint
    │   └── Start / Cancel all / Clear
    └── ResultComparisonGrid
        └── ResultCard[]
            ├── model identity + state
            ├── client TTFT / total / usage / estimated cost
            ├── streaming text or safe error
            ├── cancel / retry / copy
            └── accurate / omission evaluation
```

Keep card order stable. Desktop uses columns with a minimum readable width and horizontal overflow when needed; below 1024 px use snap-scrolling cards or a single-column view with a sticky model switcher.

### Model settings sheet

- Searchable model list on the left and one detail form on the right; full-screen layout below tablet width.
- Persistent labels for provider, display name, Base URL, model ID and API Key.
- Show the normalized destination Origin directly below Base URL.
- Key field is a normal password input, masked by default, with explicit reveal/edit and no extra trusted-device/plaintext warning.
- Model statuses include `需配置密钥`, `测试中`, `已连接`, `CORS 被端点拒绝`, `CORS/网络不可用`, `密钥无效`, `协议不兼容`, `已停用`; there is no vault state.
- “保存元数据”和“测试连接” remain distinct. Delete is destructive and requires confirmation.
- When Origin changes, show a blocking warning that the previous key was cleared.

### History

- Header states that history comes from the current browser and shows the 100-run limit.
- List rows show time, prompt excerpt, selected models and success/failure counts; no source image or thumbnail is stored.
- Detail view recreates result cards from immutable non-secret snapshots and states “原图未保留”.
- Provide confirmed manual clear and non-secret JSON export; clearing history preserves model configurations.

### Visual rules

- Preserve the existing neutral background, white surfaces, blue primary action and semantic status colors.
- Use the local/system Chinese font stack and tabular numerals for timing/usage/cost.
- No invoice-only default language; general understanding is primary and OCR/extraction appear as presets.
- Status and errors use icon + text, not color alone. Stream announcements are throttled and reduced motion is respected.
- Visually verify 375, 768, 1024, 1440 and 1536×1024.

## 8. Vercel and GitHub Release Shape

1. Create/connect the user-controlled personal GitHub repository without committing any API Key or `.env` secret.
2. Import the repository into Vercel on Hobby. Framework preset is Vite; build command is `npm run build`; output is `dist`.
3. `main` maps to Production; pull requests receive Preview deployments. No special long-lived Preview branch or Vercel Authentication is needed because the deployed artifact contains no app secret.
4. Add only static security headers and an SPA rewrite if browser-history routes are used. No Function should appear in the build output.
5. CI runs typecheck, lint, unit/contract tests, build and browser smoke tests before merge.
6. Deployment verification checks that static assets contain no key-like fixture, keys occur only in IndexedDB model records and outbound provider Headers, run history/exports contain no keys or images, and a mocked CORS failure is isolated to one card.

Vercel hosting can remain free within Hobby limits. OpenAI, Anthropic or gateway usage is billed independently by those providers.

## 9. Validation Strategy

- Unit: reducer transitions, immutable snapshots, Origin-change key clearing, timeout/cancel, Base64 conversion once, pricing null behavior and IndexedDB migrations.
- Contract: recorded/synthetic OpenAI Responses and Anthropic Messages SSE events, cumulative usage, malformed chunks, provider errors and custom base-path normalization.
- Component: dirty-prompt preset confirmation, model sheet states, key-field clearing, fixed card order and history-local labels.
- Browser: intercept network requests and assert identical image/prompt bytes, direct destination Origins, no app API request, CORS error isolation, cancellation and retry.
- Safety boundary: scan `dist`, URLs, logs, errors, history and exports for test keys while confirming the key is intentionally restored from the model-config IndexedDB store; inject hostile provider Markdown/HTML and confirm it remains inert.
- Responsive/accessibility: Playwright viewport matrix plus automated accessibility checks and keyboard-only flows.

## 10. Primary Evidence

- OpenAI official JavaScript SDK browser warning and `dangerouslyAllowBrowser`: https://github.com/openai/openai-node
- OpenAI Responses image input supports a fully qualified URL or Base64 data URL: https://platform.openai.com/docs/api-reference/responses-streaming/response/refusal/delta?lang=curl
- Anthropic official TypeScript SDK browser warning and `dangerouslyAllowBrowser`: https://github.com/anthropics/anthropic-sdk-typescript/blob/main/src/client.ts
- Anthropic vision guide documents Base64 image blocks and request limits: https://platform.claude.com/docs/en/build-with-claude/vision
- Anthropic official SDK issue showing organization-level CORS rejection: https://github.com/anthropics/anthropic-sdk-typescript/issues/703
- Vite static production build: https://vite.dev/guide/build
- Vercel Vite deployment: https://vercel.com/docs/frameworks/frontend/vite

## 11. Final Decision State

- Product, scope, UX, compatibility and risk decisions required for the MVP are resolved.
- History retains the newest 100 non-image runs, prunes the oldest automatically and supports manual clearing.
- Implementation still requires explicit approval of the final planning summary; this research document alone does not authorize development.
