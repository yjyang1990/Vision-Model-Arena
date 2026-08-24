# State Management

## State Categories

| State | Owner | Persistence |
| --- | --- | --- |
| Route | React Router | URL only |
| Configuration sheet and form | Component + React Hook Form | On explicit save |
| Model configurations, including API Key | `ModelConfigRepository` | IndexedDB `modelConfigs` |
| Current arena run and image | `ArenaOrchestrator` + reducer | Memory only |
| Run history and evaluations | `HistoryRepository` | IndexedDB, newest 100 |

Do not introduce Redux, Zustand, or a server-state cache. Promote state to `AppServicesContext` only
when multiple routes need the same stable service or configuration list.

## Scenario: Browser-only Multi-provider Run

### 1. Scope / Trigger

This contract applies whenever UI, provider adapters, image handling, and IndexedDB participate in a
single model run. It prevents key/image leakage, sequential provider execution, stale connection
approval, and retry races.

### 2. Signatures

```ts
interface VisionProviderAdapter {
  stream(input: ProviderRunInput, signal: AbortSignal): AsyncIterable<NormalizedModelEvent>;
  testConnection(config: ModelConfig, signal: AbortSignal): Promise<ConnectionTestResult>;
}

class ArenaOrchestrator {
  start(input: StartArenaInput): Promise<void>;
  retry(modelConfigId: string): Promise<void>;
  cancelModel(modelConfigId: string): void;
  cancelAll(): void;
  clear(): void;
}

class HistoryRepository {
  saveRun(snapshot: ArenaRunSnapshot, results: Record<string, ModelResultState>): Promise<void>;
}
```

IndexedDB version 1 has four stores:

```text
modelConfigs keyPath=id
runs keyPath=id, index=createdAt
results keyPath=id, indexes=runId,[runId+ordinal]
evaluations keyPath=resultId, indexes=runId,updatedAt
```

### 3. Contracts

- `StartArenaInput` contains one `File`, final visible prompt, preset ID/version, output limit, and at
  least two connected `ModelConfig` values.
- The image is read to Base64 once per run and shared as the same immutable data URL/payload.
- Each model gets an independent controller and timeout. The batch waits with `Promise.allSettled`.
- A retry uses the original in-memory image, prompt, and execution configuration. If it overlaps the
  original batch, the original batch must not dispatch `run_settled` while any controller remains.
- `ModelConfig` is the only persisted object allowed to contain `apiKey`.
- `ArenaRunSnapshot.models` is built with `toNonSecretModelSnapshot`; persisted history contains an
  image fingerprint only, never image bytes, data URL, filename, or API Key.
- New configurations and changes to API Key, provider, model ID, Base URL path, or Origin clear the
  prior connection status. An Origin change also clears an unchanged old key.
- Connection testing uses the current validated form draft, so a new or edited configuration does
  not need to be saved first. The visible test result is keyed by provider, normalized Base URL,
  API Key, model ID, and vision support; editing any of those fields immediately makes the result
  stale. Saving may persist the tested status only while that exact connection contract still
  matches.
- Official Qwen, MiniMax, Zhipu, Doubao, Kimi, and DeepSeek configurations share the native OpenAI Chat
  Completions adapter. Its explicit request Header allowlist is Authorization and Content-Type;
  browser SDK-specific `x-stainless-*` Headers are forbidden for these compatible endpoints.
- Provider changes follow the dependent-selection reset convention below; a preset default model ID
  is only for complete built-in seed configurations, not an implicit form selection.
- Changing provider to a different or invalid Origin clears the draft API Key before connection
  testing can dispatch a request.
- No environment key is required. Credential-shaped `VITE_*` values are forbidden.

### Convention: Parent Presets Reset User-owned Dependent Selections

**What**: A parent preset transition applies the new platform context, then atomically clears every
dependent value that requires a separate user choice. In the model configuration form, changing
provider resets model ID, pricing, price source, and the pricing binding baseline. Only a later exact
model selection/input may restore an official price.

**Why**: `ProviderPreset.defaultModelId` is valid when creating a complete built-in seed, but reusing
it during a form provider change silently makes a model choice for the user. The exact-model price
matcher then appears to price by provider even though its lookup is correct.

```ts
// Wrong: changing the parent implicitly chooses a child and derives its price.
setValue('modelId', preset.defaultModelId);

// Correct: establish the new parent context and an explicit empty child binding.
const emptyModelBinding = resolvePricingBinding(provider, preset.defaultBaseUrl, '');
pricingBindingBaselineRef.current = emptyModelBinding.key;
setValue('modelId', '');
applyOfficialPricing(null, provider, true);
```

**Tests**: First assert that changing provider yields an empty model and unconfigured price. Then
select two differently priced models from the same provider and assert both price pairs, so an
accidental provider-level mapping cannot satisfy the regression.

### 4. Validation & Error Matrix

| Condition | Required result |
| --- | --- |
| Empty, over 5 MB, unsupported, signature mismatch, or undecodable image | Block run with image error |
| Fewer than two ready models or blank prompt | Block run with actionable readiness text |
| Missing key, disabled/no-vision model, or connection status not `connected` | Block run |
| Draft connection test has a blank key or invalid required field | Do not call the adapter; show form feedback |
| A tested connection-contract field changes | Hide the old result and do not persist it on save |
| Non-HTTPS URL, URL credentials, or fragment | Reject configuration save |
| Explicit provider CORS rejection in response | `cors_blocked` |
| Browser failure without a Response | `cors_or_network` |
| HTTP 401/403, 404/model missing, 429 | `invalid_key`, `model_unavailable`, `rate_limited` |
| Per-model abort from deadline | `timed_out`, siblings continue |
| User abort | `cancelled`, siblings continue |
| Stream ends without terminal event | `protocol_mismatch` |
| History write fails | Preserve current results and set `historyError` |

### 5. Good/Base/Bad Cases

- Good: two adapters receive the same prompt/Base64 concurrently; one fails and the other completes;
  cards retain selection order and history stores only safe projections.
- Base: usage or price is absent; output still succeeds and cost displays as unavailable.
- Bad: serially await adapters, persist the full run snapshot, reuse a `connected` state after a key
  change, or mark a run settled while an overlapping retry still has a controller.

### 6. Tests Required

- Unit: reducer terminal-state rules, fixed order, whitelist projection, nullable cost, endpoint
  normalization, error classification, one image encode, retry overlap, timeout, and 101st-run prune.
- Contract: OpenAI data URL, Anthropic Base64 and direct-browser header, native Chat data URL,
  split SSE frames, keep-alive comments, completion/usage events, authentication Header allowlists,
  and secret redaction.
- E2E: same prompt/image to two origins, sibling failure isolation, connection test, masked key and
  refresh persistence, testing a complete unsaved draft, invalidating stale test results,
  undecodable-image blocking, history restoration, and supported viewports.
- Build: no source maps, server output, test keys, or credential-shaped `VITE_*` values in `dist/`.

### 7. Wrong vs Correct

```ts
// Wrong: completion order controls UI order and failure rejects the whole batch.
const results = await Promise.all(configs.map(runModel));

// Correct: ordinal comes from the immutable snapshot and failures are isolated.
await Promise.allSettled(configs.map((config) => runModel(config, snapshot, startedAt)));
```

```ts
// Wrong: apiKey and image bytes become history by object spreading.
history.put({ ...snapshot, configs });

// Correct: build persisted DTOs from explicit non-secret fields.
history.put(toPersistedRun(snapshot, results));
```

## Quality Check

- Trace UI -> orchestrator -> adapter and UI -> repository -> IndexedDB in both directions.
- Confirm terminal events cannot regress and a retry does not read edited current-form values.
- Search every serialization boundary for `apiKey`, `dataUrl`, and `base64Payload`.
