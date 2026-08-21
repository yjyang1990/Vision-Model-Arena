# Evidence and First-Principles Notes

## Status

- Planning evidence, 2026-08-21.
- This file records repository facts and reasoning inputs; it is not an approved product decision.

## Design Evidence

- [Main comparison page](design/arena-main.png): one uploaded image, model chips, one shared instruction, three result cards, latency/cost metrics, manual quality actions.
- [API configuration drawer](design/arena-api-config.png): provider, Base URL, masked API Key, model ID, vision capability, connection test and save feedback.

## Repository Evidence

- The origin Remittance repository's root `README.md` states that it is an analysis and planning repository and does not carry product code, build scripts, or deployment configuration.
- No application package, dependency manifest, frontend framework, backend runtime, database, or test runner exists in the current repository.
- Existing backend and frontend specs are scoped to Remittance Onboarding. They provide useful security and quality principles, but their Java/Spring/MySQL and session contracts cannot be imposed on a new unrelated tool without an explicit architecture decision.
- Therefore, repository evidence cannot select the product stack. It does establish that adding runnable product code here would require an explicit scope change.
- The user chose an independent sibling project. The task and its evidence were migrated into `/Users/yyj/Project/develop/pagsmile/Vision-Model-Arena` on 2026-08-21 after that directory was initialized with Trellis.

## First-Principles Constraints

1. A fair side-by-side comparison requires the same user image and instruction to reach every selected model, with provider-required transformations made visible.
2. Provider request, response, streaming, usage and error schemas differ, so a normalized adapter boundary is required even when several providers claim OpenAI compatibility.
3. API Keys are secrets. The user has explicitly accepted plaintext IndexedDB persistence for a personal trusted-device tool; the app must therefore be honest that same-origin scripts, extensions, DevTools or a browser-profile reader can obtain them.
4. A model’s self-reported confidence is not ground truth. Objective effect scores require a reference answer; otherwise comparison is human preference or rubric-based review.
5. One failed provider must not determine the outcome of unrelated provider calls, so concurrency and error states must be isolated per model.
6. Price metadata changes independently of code and is not always reported by an API. Cost must be versioned and explicitly labeled as estimated.
7. With browser-direct calls, a custom Base URL is no longer a server-side SSRF target. It instead becomes the exact party receiving the entered key and must support browser CORS; Origin changes and redirects therefore need explicit credential-binding rules.

## Planning Implications

- The user resolved deployment as a Vercel-hosted static frontend for personal use; application authentication, server secret storage and SSRF controls are no longer required for the MVP.
- The user selected simple plaintext IndexedDB persistence for complete model configurations, including API Keys, and rejected vault/encryption complexity. This is a confirmed personal-use risk acceptance rather than a security guarantee.
- Custom Base URLs are limited by browser CORS and explicit destination-Origin confirmation rather than a server allowlist.
- Code location is resolved: implementation belongs in the independent sibling `Vision-Model-Arena` project, not this Remittance repository.
- Planning artifacts now live with the target project; no parallel task copy should be maintained in the origin repository.
- Provider scope and recognition task can be decided after the deployment model without blocking the first decision.
