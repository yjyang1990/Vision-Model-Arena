# OpenAI and Anthropic Vision API Contracts

## Status

- Researched from first-party documentation on 2026-08-21.
- Planning input for the MVP; concrete SDK versions remain an implementation-time decision.

## Sources

### OpenAI

- [Create a model response](https://developers.openai.com/api/reference/cli/resources/responses/methods/create)
- [TypeScript Responses API image input example](https://developers.openai.com/api/reference/typescript/resources/beta/subresources/responses/methods/create)
- [Current text-and-vision model overview](https://developers.openai.com/api/docs/models/text)

### Anthropic

- [Vision guide](https://platform.claude.com/docs/zh-CN/build-with-claude/vision)
- [Create a Message](https://platform.claude.com/docs/en/api/messages/create)
- [Streaming Messages](https://platform.claude.com/docs/en/build-with-claude/streaming)
- [Authentication](https://platform.claude.com/docs/en/manage-claude/authentication)

## Confirmed Provider Differences

| Concern | OpenAI adapter | Anthropic adapter |
| --- | --- | --- |
| Primary endpoint | `POST /v1/responses` | `POST /v1/messages` |
| Authentication | Bearer API key | `x-api-key` plus `anthropic-version` |
| Image content | `input_image` with URL or base64 data URL | `image` content block with base64, URL, or file source |
| Text content | `input_text` in a user message | `text` block in a user message |
| Streaming | SSE response events | SSE message/content-block events |
| Usage | Normalize response usage when returned | Normalize message usage; streaming usage is cumulative |
| System instruction | System/developer instruction or message | Top-level `system` parameter |

Anthropic recommends placing image content before the text query. The adapter may reorder the two provider content blocks while preserving the same image and text semantics sent to every model.

## Proposed Normalized Adapter Contract

```text
VisionProviderAdapter
  testConnection(modelConfig) -> ConnectionTestResult
  streamRecognition(runInput, modelConfig, signal) -> AsyncIterable<ProviderEvent>

RunInput
  imageBytes
  mediaType
  prompt
  maxOutputTokens

ProviderEvent
  started | textDelta | usage | completed | failed
```

The orchestration layer owns concurrency, cancellation, timestamps and result persistence. Provider adapters own authentication headers, request payloads, SSE parsing, output extraction, usage mapping and provider-error sanitization.

## MVP Decisions Supported by the Evidence

- Implement exactly two adapter types: `openai` and `anthropic`.
- A custom model means a user-supplied model ID, API Base URL and API Key attached to one of those two types.
- Do not expose arbitrary headers, payload templates, response selectors or scripts.
- Send image bytes inline for the single-image, single-turn MVP; do not add provider file-upload lifecycle management.
- Use streaming so `first_response_ms` is measured at the first textual delta and `total_latency_ms` at the terminal event.
- Normalize input/output Token usage when a provider returns it; preserve “unavailable” when it does not.
- Do not hard-code current model aliases or pricing. Model IDs are configuration, and optional pricing metadata must be explicitly versioned if cost estimation is enabled.

## Compatibility Recommendation

- Accept JPEG, PNG and WebP for the MVP. Exclude animated GIF to avoid provider and first-frame interpretation differences.
- Apply one shared size validation before dispatch. Any provider-specific rejection remains isolated to that model card.
- Keep provider-specific image detail/resizing settings out of the MVP UI; use documented defaults and record the effective adapter configuration with the run.
