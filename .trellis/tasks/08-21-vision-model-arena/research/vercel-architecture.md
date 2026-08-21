# Research: Vercel Architecture, Project Structure, Runtime Logic and UI Plan

> **Superseded on 2026-08-21:** The user subsequently confirmed a pure frontend application whose browser sends inline Base64 images directly to model providers. This full-stack Function/Neon/Blob plan is retained only as decision history. The active implementation recommendation is [static-frontend-architecture.md](static-frontend-architecture.md).

- Decision: direct deployment on Vercel
- Status: superseded; do not implement
- Date: 2026-08-21
- Supersedes: the provisional Electron recommendation in `architecture-and-ui-options.md`

## 1. Outcome

Use a Vercel-native full-stack web application:

| Layer | Selection | Reason |
| --- | --- | --- |
| Web framework | Next.js 16.x App Router + React 19.x + TypeScript | Native Vercel deployment, Route Handlers, server rendering and streamed responses without a separate backend repository |
| Runtime | Vercel Node.js Functions with Fluid Compute | Provider SDKs, Node crypto, database access and model streams fit Node better than Edge; execution duration is configurable |
| AI integration | Vercel AI SDK Core plus `@ai-sdk/openai` and `@ai-sdk/anthropic`, wrapped by an application-owned adapter | Both providers support custom `baseURL`, image inputs and streaming while the product keeps control of normalized events, metrics and errors |
| Hosting budget | Vercel Hobby only | No Vercel subscription, paid add-on or automatic paid overage is permitted |
| Database | Neon Free Postgres through Vercel Marketplace + Drizzle ORM | Vercel Functions have no durable local filesystem; Neon has a free plan and preview-environment integration |
| Image staging | Vercel Private Blob with direct browser upload | Avoids routing image bytes through the 4.5 MB Function request-body limit; private objects can be fetched only in the server boundary |
| Secret storage | AES-256-GCM encrypted credential records in Postgres; master key in a Vercel Sensitive Environment Variable | Complete provider keys never return to the browser or appear as plain database values |
| UI | Tailwind CSS 4.x, copy-owned shadcn/ui primitives, React Hook Form and Zod | Fast delivery, accessible primitives, explicit validation and full ownership of visual styling |
| Tests | Vitest + React Testing Library + provider contract fixtures + Playwright | Covers domain behavior, stream normalization, UI state, key leakage and the deployed critical path |

Do **not** use AI Gateway in the MVP: the product requirement is to call user-configured OpenAI/Anthropic endpoints with their own credentials and Base URLs. AI SDK is an internal protocol adapter, not the product boundary. Do **not** use `useChat`: this is a one-shot comparison workflow, not a multi-turn chat product.

Pin exact dependency versions when implementation begins; do not encode an unverified future minor version in the plan.

## 2. Hobby-Only Access Model

A hosted application that persists provider API Keys and accepts custom outbound Base URLs must not be public and unauthenticated. Hobby cannot protect the production domain with `All Deployments`, but it can protect Preview and generated deployment URLs with Standard Protection.

### Confirmed MVP — protected long-lived Preview branch

- Applicable only to personal, non-commercial, primarily single-user use permitted by Vercel Hobby.
- Connect the user-controlled **personal GitHub repository** and keep a long-lived `hobby-live` branch. Its branch-specific Preview URL always follows the latest deployment on that branch. The local repository currently has no remote; the exact URL and credentials are supplied only during implementation.
- Enable **Standard Protection + Vercel Authentication**. Open the stable branch URL after signing into the owning Vercel account.
- Keep the product's “no application account system” scope: no users table, login pages, sessions, password reset, organizations or RBAC.
- Configure `DATABASE_URL`, `BLOB_READ_WRITE_TOKEN` and `CREDENTIAL_MASTER_KEY` for **Preview only**.
- Set `APP_DEPLOYMENT_MODE=private-preview` only in Preview. Missing/other values fail closed before rendering pages or executing APIs.
- Let the public Production deployment render only an unavailable/404 response and give it no database, Blob or encryption secrets.
- Hobby allows at most one external Vercel user in addition to the owner; the MVP does not promise team collaboration.

This still uses Vercel directly and costs $0 within free quotas. Its trade-off is that the product entry is a Vercel Preview branch URL rather than the short production domain.

### Deferred alternative — Hobby production URL plus free application authentication

- Use Clerk Hobby or another free authentication provider and protect every product page, upload token endpoint and API Route Handler.
- Restrict access to an explicit owner email/user-ID allowlist. This remains a single workspace and does not require per-user data ownership yet.
- Configure production secrets only after deployed tests prove anonymous requests cannot reach any privileged route.
- If more than the owner will have independent data, add `owner_id`, row authorization, per-user secret isolation, quotas and audit behavior before launch.

This provides a normal production URL at $0 within both services' free tiers, but adds an authentication vendor, login UI, middleware, session tests and more failure modes.

### Rejected option — public without authentication

An obscure URL, browser-only “admin flag” or hidden button is not access control. Public no-auth deployment with persisted API Keys remains rejected.

### Future-use terms gate

Vercel states that Hobby is for personal, non-commercial use. If this arena is a company-internal tool, client deliverable, monetized service or other commercial workload, the requirement set “Vercel + no subscription” is not valid. The plan must then change hosting platform or budget rather than work around the terms.

## 2.1 Free Resource Envelope

Current free allowances are sufficient for light personal evaluation, but they are capacity limits rather than an SLA:

| Resource | Hobby/free evidence | Design response |
| --- | --- | --- |
| Vercel Functions | Free quota includes 4 active CPU-hours, 360 GB-hours provisioned memory and 1,000,000 invocations; Fluid Compute Function maximum is currently up to 300 seconds | Use one streamed invocation per run, cap model count, use a 90-second product timeout and never retry automatically without a user action |
| Vercel Blob | Current Hobby allowance includes 1 GB storage, 10 GB transfer, 2,000 advanced operations and 10,000 simple operations per month | Keep source images transient, direct-upload once, fetch once per run, delete immediately and sweep expired leases lazily |
| Neon Free | Marketplace plan starts at $0; current Free allowance includes 0.5 GB storage and a finite monthly compute allowance | Store text/config/history only, paginate history and add retention cleanup before the database approaches quota |
| Authentication | Vercel Authentication is free for Standard-protected Preview URLs; Clerk Hobby currently has a no-card free tier if production auth is selected | Prefer Preview protection to avoid adding an auth subsystem |
| Model providers | Not covered by Vercel | The user-supplied OpenAI/Anthropic-compatible account bears model-call charges and rate limits |

When a free quota is exhausted, fail visibly and wait for reset/cleanup. Do not silently switch providers, drop security controls or enable paid resources.

## 3. Deployment Topology

```text
Vercel-authenticated browser on protected Preview branch URL
  ├─ Next.js pages and client components
  ├─ direct upload ────────────────> Vercel Private Blob
  └─ small JSON requests / stream ─> Vercel Node Functions
                                         ├─ access + input validation
                                         ├─ ArenaRunService
                                         ├─ OpenAI / Anthropic adapters
                                         ├─ AES-GCM credential service
                                         ├─ Neon Postgres
                                         └─ fetch/delete Private Blob
```

Runtime region should be placed close to Neon. Model-provider latency is external and globally variable, whereas every request touches the database; this makes database proximity the stable optimization target.

## 4. Core Runtime Logic

### 4.1 Model configuration

1. The browser submits provider type, display name, model ID, HTTPS Base URL, vision flag and a new API Key over TLS.
2. The Route Handler validates the schema and outbound endpoint policy.
3. The credential service encrypts the key using a random 96-bit IV, AES-256-GCM and a versioned master key from a Vercel Sensitive Environment Variable.
4. Postgres stores ciphertext, IV, authentication tag and key version separately from non-secret model metadata.
5. The response returns only model metadata, connection status and a mask such as `sk-••••1234`; it never returns the complete key.
6. A connection test loads and decrypts the key only inside the Node Function, performs a minimal vision-capability request, sanitizes the provider error and persists only the result metadata.

Editing a model without entering a new key preserves the existing credential. Entering a replacement key creates a new encrypted secret version. Disabling or deleting a configuration cannot mutate historical run snapshots.

### 4.2 Image upload

1. The browser validates provisional client limits and decodes a preview.
2. It obtains a short-lived client-upload token from a protected Route Handler.
3. The browser uploads directly to a **private** Blob path scoped to a generated run draft ID. Image bytes never pass through a normal Function request body.
4. The execute endpoint validates Blob ownership/path, content type, byte size and image magic bytes again on the server.
5. The Function fetches the private Blob once and shares the same byte buffer with every selected adapter, preserving comparison fairness.
6. The Blob is deleted in a `finally` path when the run reaches a terminal state.
7. Because Vercel Cron invokes only Production deployments, each authenticated upload-token request or arena page visit runs a bounded asynchronous sweep of expired `blob_leases`; a manual protected cleanup action is also available.

The default recommendation is transient source images: history keeps prompt, model snapshots, outputs, metrics and evaluations, but not the original image. Long-term image retention remains a product decision.

### 4.3 Arena execution and streaming

1. `POST /api/runs` receives only the Blob reference, shared prompt and ordered internal model configuration IDs.
2. The server verifies at least two active vision configurations, snapshots their non-secret settings and creates one run plus one pending result row per model.
3. `POST /api/runs/{runId}/execute` returns a streamed `application/x-ndjson` response. Fetch streaming is used instead of `EventSource` because execution is a protected POST operation.
4. `ArenaRunService` resolves credentials, creates an `AbortController` and timeout for each model, then starts all adapters concurrently.
5. Each adapter calls `streamText` with an image message, but maps `fullStream` into the product-owned event contract:

```text
run_started
model_started
model_text_delta
model_usage
model_completed | model_failed | model_timed_out
run_completed
```

6. The server records monotonic start time, first meaningful text delta and terminal time. TTFT and total latency are therefore measured at the controlled server boundary.
7. Provider failures are caught per model with `Promise.allSettled`; one rejection emits only that model's terminal event and never closes sibling tasks.
8. The browser reducer updates fixed-position result cards independently and throttles streamed rendering/accessibility announcements.
9. Terminal results, sanitized errors, raw text, usage and pricing-version snapshots are written to Postgres. Provider usage/cost stays nullable when not trustworthy.
10. A single-card retry creates a new attempt under the same run/result identity, uses the original prompt/image/model snapshot and opens a focused stream for that attempt.

Recommended initial timeout is configurable per deployment and lower than the Function maximum. Do not make the infrastructure maximum the user-facing timeout.

### 4.4 Cancellation and disconnects

- “Cancel all” aborts every non-terminal model controller; a card-level cancel aborts one controller.
- Client disconnect aborts remaining upstream provider streams where the runtime exposes the signal and marks unfinished attempts as interrupted.
- The UI never interprets a lost browser stream as model success. Reload reconciles from persisted attempt state.
- An interrupted run can be retried but is not silently resumed in the MVP; durable background workflows are out of scope.

## 5. Provider Adapter Boundary

```ts
type VisionProviderAdapter = {
  testConnection(input: TestConnectionInput): Promise<TestConnectionResult>;
  stream(input: VisionRunInput): AsyncIterable<NormalizedModelEvent>;
};
```

The domain and application layers must not import AI SDK provider-specific result types. Infrastructure adapters own:

- OpenAI Responses versus Anthropic Messages request construction;
- provider option names and image-part conversion;
- text delta, finish reason, usage and provider metadata normalization;
- safe error classification (`unauthorized`, `rate_limited`, `timeout`, `invalid_request`, `upstream`, `unknown`);
- output-limit mapping and documented protocol differences.

Store a provider request snapshot that excludes secrets and image bytes. Never log the raw request object because SDK objects can contain authorization data.

## 6. Data Model

```text
model_configs
  id, provider, display_name, base_url, model_id, supports_vision,
  enabled, connection_status, created_at, updated_at

model_credentials
  model_config_id, ciphertext, iv, auth_tag, key_version,
  masked_suffix, rotated_at

arena_runs
  id, prompt, prompt_preset_id, prompt_preset_version,
  image_fingerprint, image_blob_path(nullable),
  status, selected_model_count, created_at, completed_at

arena_results
  id, run_id, model_config_id(nullable), model_snapshot_json,
  ordinal, status, output_text, sanitized_error_code,
  ttft_ms, total_ms, input_tokens, output_tokens,
  estimated_cost_minor, currency, pricing_version

run_attempts
  id, result_id, attempt_no, status, timing/usage/error fields, created_at

evaluations
  result_id, verdict(accurate|omission|null), note(nullable), updated_at

blob_leases
  run_id, pathname, status, expires_at, deleted_at
```

Use UUID/ULID internal IDs. Historical results keep a complete non-secret model snapshot so later edits/deletion do not rewrite history. JSON is appropriate for snapshots and raw provider metadata; searchable lifecycle fields remain typed columns.

If public application authentication is chosen, add workspace/user ownership and authorization indexes before any implementation—not as a later migration shortcut.

## 7. Custom Base URL Security

Remote custom URLs create SSRF and credential-exfiltration risk. The secure MVP policy is:

- HTTPS only, default port 443, no embedded credentials, fragments or IP-literal hosts;
- exact hostname allowlist controlled by the deployment owner, with official provider hosts included by default;
- resolve and reject loopback, private, link-local, multicast, reserved and metadata-service destinations for IPv4 and IPv6;
- revalidate on save, connection test and every model call;
- disable redirects, or validate every redirect target before following;
- never send an OpenAI key to an Anthropic endpoint or reuse credentials across configurations;
- redact URLs/query strings and authorization data from errors and logs.

An unrestricted arbitrary runtime Base URL field is not acceptable on a hosted deployment. The UI may still allow custom endpoints, but only hosts approved in deployment configuration are callable.

## 8. Proposed Project Structure

```text
src/
├── app/
│   ├── (product)/
│   │   ├── page.tsx                         # arena workspace
│   │   └── history/
│   │       ├── page.tsx
│   │       └── [runId]/page.tsx
│   ├── api/
│   │   ├── uploads/route.ts                 # Private Blob client-upload token
│   │   ├── model-configs/
│   │   │   ├── route.ts
│   │   │   └── [configId]/
│   │   │       ├── route.ts
│   │   │       └── test/route.ts
│   │   ├── runs/
│   │   │   ├── route.ts
│   │   │   └── [runId]/
│   │   │       ├── route.ts
│   │   │       ├── execute/route.ts
│   │   │       └── results/[resultId]/retry/route.ts
│   ├── layout.tsx
│   └── globals.css
├── features/
│   ├── arena/
│   │   ├── components/
│   │   ├── hooks/use-arena-run.ts
│   │   ├── state/arena-reducer.ts
│   │   └── schemas.ts
│   ├── model-config/
│   └── history/
├── components/
│   ├── ui/                                # copy-owned shadcn primitives
│   └── app-shell/
├── server/
│   ├── domain/                            # entities, state machines, errors
│   ├── application/                       # use cases and ArenaRunService
│   ├── infrastructure/
│   │   ├── ai/
│   │   │   ├── openai-adapter.ts
│   │   │   ├── anthropic-adapter.ts
│   │   │   └── normalized-events.ts
│   │   ├── db/
│   │   │   ├── client.ts
│   │   │   ├── schema.ts
│   │   │   └── repositories/
│   │   ├── blob/
│   │   │   └── cleanup-expired-leases.ts
│   │   ├── security/
│   │   │   ├── credential-vault.ts
│   │   │   └── outbound-url-policy.ts
│   │   └── telemetry/
│   └── env.ts
├── shared/
│   ├── contracts/                         # Zod request/event DTOs
│   └── types/
└── test/
    ├── fixtures/providers/
    └── factories/
drizzle/
tests/
├── unit/
├── integration/
├── contract/
└── e2e/
```

Dependency direction:

```text
app/features -> shared contracts <- server application -> server domain
                                      |
                                      v
                               infrastructure
```

Only Route Handlers may compose server infrastructure. Client modules must never import `src/server`, database clients, provider packages or secret-bearing environment variables. Add `server-only` guards to privileged modules.

## 9. UI Information Architecture

### Main arena

```text
AppShell
├── TopBar
│   ├── Product mark
│   ├── History link
│   └── Model access action
└── ArenaWorkspace
    ├── InputPanel
    │   ├── ImageDropzone / Preview
    │   ├── PromptPresetSelect
    │   ├── SharedPromptField
    │   └── ModelMultiSelect
    ├── RunToolbar
    │   ├── Selected/running/succeeded/failed summary
    │   ├── Start or Cancel all
    │   └── Clear run
    └── ResultComparisonGrid
        └── ResultCard[]
            ├── Model identity + StatusBadge
            ├── TTFT / total / tokens / estimated cost
            ├── StreamingOutput or sanitized error
            ├── Retry / Copy
            └── Accurate / Omission evaluation
```

Keep model order fixed from selection through completion. Each card follows:

```text
idle -> queued -> connecting -> streaming
                         └────> succeeded | failed | timed_out | cancelled
```

Completion order must never reorder cards. A retry is a new attempt shown inside the same card and does not erase the prior failure record.

The default preset is general image understanding. Built-in OCR and structured-extraction presets only replace the visible prompt after user confirmation when the field is dirty. They do not select special provider parameters or enable hidden parsing. Run history shows both the preset label/version and the exact final prompt.

### Model access sheet

- Desktop: right-side sheet with a searchable model list and detail form.
- Mobile/tablet: full-screen route/sheet; do not squeeze the list and form side-by-side.
- Persistent labels for provider, display name, Base URL, model ID and API Key.
- Provider selection explains the actual native protocol (`Responses` or `Messages`).
- Existing secret shows only a mask; blank means “keep current key,” not “erase key.”
- Save and connection test are distinct operations with independent progress/error states.
- Disable and delete are separate; destructive delete requires typed/explicit confirmation.
- Disallowed Base URL hosts fail before any connection test and explain the deployment allowlist policy.

### History

- List by time with image fingerprint/placeholder, prompt excerpt, model counts and success/failure summary.
- Detail page recreates the comparison grid from immutable snapshots.
- History identifies whether the run started from general-understanding, OCR or structured-extraction preset while preserving the exact edited prompt.
- If images are transient, show “source image not retained” rather than a broken thumbnail.
- Evaluation changes can be saved without modifying historical provider output.

### Visual and responsive rules

- Preserve the approved light, high-contrast visual direction: neutral page background, white surfaces, blue primary action, semantic success/warning/destructive colors.
- Replace invoice-only placeholder content with a varied general-vision example; document/OCR imagery may appear only as one preset example.
- Use CSS semantic tokens rather than raw colors inside feature components.
- At `>= 1280px`, show three stable comparison columns with a practical minimum width around 360 px; more models use horizontal overflow.
- At `768–1279px`, use horizontally scrollable snap cards and a sticky summary toolbar.
- Below `768px`, use one card at a time or a vertical list with a sticky model switcher; never compress three columns into unreadable cards.
- Long output scrolls inside a deliberate content area or expands on command. Header and metric rows remain aligned across cards.
- Interactive targets are at least 44×44 px; visible focus, keyboard operation, text/icon status redundancy and reduced-motion behavior are required.
- Streaming deltas update visually in batches and announce a throttled status summary through `aria-live`; do not make screen readers announce every token.
- Do not show an account avatar when using Deployment Protection only. If application authentication is later selected, introduce a real user menu deliberately.

## 10. Implementation Sequence

1. **Approve remaining product decisions** — approve image/history retention and Base URL allowlist ownership.
2. **Foundation** — scaffold Next.js, TypeScript, lint/test tooling and environment validation; implement `APP_DEPLOYMENT_MODE` fail-closed behavior before connecting secrets.
3. **Hobby deployment boundary** — connect the approved personal GitHub repository, create the long-lived `hobby-live` Preview branch, enable Standard Protection and prove Production exposes no product routes or secrets.
4. **Security and persistence** — Drizzle schema/migrations, Neon repositories, credential vault, key-rotation metadata, log redaction and outbound URL policy.
5. **Model configuration** — CRUD, masked secret semantics, connection tests and configuration sheet.
6. **Image staging** — Private Blob direct upload, server verification, leases, terminal deletion, bounded lazy sweep and manual cleanup.
7. **Provider contracts** — OpenAI and Anthropic fixture-driven adapters, normalized event stream, usage/error mapping and timeout behavior.
8. **Arena orchestration** — run snapshots, concurrent independent tasks, streamed NDJSON, cancellation, retry and terminal persistence.
9. **Arena UI** — upload/prompt/model selection, result reducer/cards, metrics, evaluation and responsive/accessibility states.
10. **History** — list/detail views, snapshot reconstruction and retention cleanup.
11. **Quality gate** — unit/contract/integration/e2e tests, secret-leak assertions, SSRF cases, free-quota exhaustion, slow/failed providers, deployed streaming and Blob cleanup verification.

## 11. Verification Strategy

- Contract fixtures cover OpenAI and Anthropic text deltas, finish reasons, usage, malformed chunks, rate limits and early disconnects without calling paid APIs.
- Orchestrator tests prove that a rejected model does not abort siblings and that card ordering is stable.
- Security tests search API responses, database non-secret columns, logs and browser storage for complete test keys.
- URL-policy tests include IPv4/IPv6 loopback, private/link-local ranges, encoded hosts, redirects, credentials and DNS-change cases.
- Upload tests prove images larger than the Function body limit use direct Blob upload and are deleted on success, failure, lazy sweep and manual cleanup.
- Playwright covers configure → upload → run 3 mocked models → one failure → retry → evaluate → history.
- Preview deployment verification covers Vercel Authentication, stable branch URL, Node runtime duration, streaming, Neon connectivity and private Blob access.
- Git integration verification proves a push to `hobby-live` updates the stable protected branch URL while the public Production entry remains disabled.
- Production deployment verification proves anonymous requests receive only disabled/404 responses and that Production has no database, Blob or encryption-key environment values.

## 12. First-party Evidence

- Next.js on Vercel: https://vercel.com/docs/frameworks/full-stack/nextjs
- Vercel Function limits: https://vercel.com/docs/functions/limitations
- Streaming Functions: https://vercel.com/docs/functions/streaming-functions
- Function duration: https://vercel.com/docs/functions/configuring-functions/duration
- Function regions: https://vercel.com/docs/functions/configuring-functions/region
- Deployment Protection: https://vercel.com/docs/deployment-protection
- Vercel Authentication: https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication
- Vercel Hobby plan: https://vercel.com/docs/plans/hobby
- Vercel environments and stable branch URLs: https://vercel.com/docs/deployments/environments
- Vercel generated URLs: https://vercel.com/docs/deployments/generated-urls
- Cron production-only behavior: https://vercel.com/docs/cron-jobs
- Vercel Marketplace storage: https://vercel.com/docs/marketplace-storage
- Postgres on Vercel: https://vercel.com/docs/postgres
- Private Blob: https://vercel.com/docs/vercel-blob/private-storage
- Blob client uploads: https://vercel.com/docs/vercel-blob/client-upload
- Blob Hobby usage and pricing: https://vercel.com/docs/vercel-blob/usage-and-pricing
- Neon Free pricing: https://neon.com/pricing
- Sensitive Environment Variables: https://vercel.com/docs/environment-variables/sensitive-environment-variables
- AI SDK OpenAI provider: https://ai-sdk.dev/providers/ai-sdk-providers/openai
- AI SDK Anthropic provider: https://ai-sdk.dev/providers/ai-sdk-providers/anthropic
- AI SDK `streamText`: https://ai-sdk.dev/docs/reference/ai-sdk-core/stream-text

## 13. Remaining Product Decisions

1. How long should prompts, outputs, evaluations and optionally source images be retained?
2. Who manages the approved custom Base URL hostname allowlist, and are arbitrary unapproved hosts explicitly rejected?
