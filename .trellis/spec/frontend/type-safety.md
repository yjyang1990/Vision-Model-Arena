# Type Safety

## Compiler Contract

`tsconfig.app.json` uses strict TypeScript with `noUncheckedIndexedAccess`,
`exactOptionalPropertyTypes`, unused checks, and no emit. Do not weaken these flags to accommodate a
new dependency or feature.

## Type Organization

- Domain types live beside the contract in `src/core/`.
- Provider request interfaces live in `infrastructure/providers/contracts.ts` and only expose
  normalized core events.
- Persisted DTOs live with their repository and contain explicit serializable fields.
- Component-only props stay local to the component file.
- Use `import type` whenever the import is type-only.

## Runtime Validation

Use Zod for mutable configuration data at form and IndexedDB boundaries. Normalize endpoint URLs
before parsing/saving. Treat caught SDK, browser, and IndexedDB errors as `unknown` and convert them
to a safe typed error before they reach UI state.

```ts
const saved = modelConfigSchema.parse({
  ...input,
  baseUrl: endpoint.baseUrl,
  origin: endpoint.origin,
});
```

## Secret-safe Projection

Never remove secrets by destructuring or deleting fields from a full object. Build an allowlisted
`NonSecretModelSnapshot` so future sensitive fields cannot leak by default.

```ts
export function toNonSecretModelSnapshot(config: ModelConfig): NonSecretModelSnapshot {
  return {
    id: config.id,
    provider: config.provider,
    displayName: config.displayName,
    baseUrl: config.baseUrl,
    origin: config.origin,
    modelId: config.modelId,
    supportsVision: config.supportsVision,
    pricing: config.pricing,
  };
}
```

## Forbidden Patterns

```ts
// Wrong: new fields silently enter persisted history.
const { apiKey: _apiKey, ...snapshot } = config;

// Wrong: bypasses validation at an untrusted boundary.
const record = request.result as ModelConfig;

// Correct: validate and project explicitly.
const config = modelConfigSchema.parse(request.result);
const snapshot = toNonSecretModelSnapshot(config);
```

- Do not use `any`, `@ts-ignore`, non-null assertions to hide missing-state bugs, or broad type
  assertions around network/storage payloads.
- A narrow test-only assertion is acceptable only when constructing a browser primitive that jsdom
  cannot instantiate directly; production boundaries remain validated.

## Quality Check

- `npm run typecheck` passes with no compiler-option relaxation.
- Zod validates model configuration loaded from IndexedDB.
- Serialized run, result, evaluation, and export types contain neither `apiKey` nor image payloads.
- Provider error objects are sanitized to `SafeProviderError` before entering reducer/history state.
