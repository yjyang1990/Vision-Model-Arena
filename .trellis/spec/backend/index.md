# Backend Development Guidelines

## Status: Not Applicable

Vision Model Arena intentionally has no application backend. Vercel serves only the Vite `dist/`
directory. Do not add Route Handlers, Vercel/Edge Functions, API proxies, authentication services,
cloud databases, object storage, queues, cron jobs, or server-side secrets without a new approved
architecture decision.

Provider requests go directly from the browser to the user-configured HTTPS Origin. Images remain
in page memory and model configurations/history use the browser's IndexedDB.

## Boundary Check

- `dist/` contains static HTML/CSS/JS only.
- The repository has no `api/`, `server/`, or Function output.
- Vercel has no API Key environment variables or paid runtime dependencies.
- Endpoints that do not support browser CORS are unsupported; do not work around this with a proxy.

For browser storage, provider, error, and quality contracts, use the
[frontend specifications](../frontend/index.md). The other files in this directory are inactive
templates and must not be treated as implementation guidance for this project.
