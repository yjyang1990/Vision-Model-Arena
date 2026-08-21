# Hook Guidelines

## Context Pattern

`AppServicesProvider` owns stable database, repository, and adapter instances. Consumers access the
typed value through `useAppServices`.

```text
src/app/services.tsx          # component-only Fast Refresh boundary
src/app/services-context.ts   # context contract and useAppServices hook
```

Keep the provider and hook in separate modules. Do not suppress
`react-refresh/only-export-components` to co-locate them.

## Effects and Async Work

- Instantiate long-lived services once with lazy `useState` or `useMemo`.
- Dispose the `ArenaOrchestrator` from an effect cleanup so in-flight requests and object URLs are
  released on navigation.
- Use `useLayoutEffect` when switching a controlled form to another model must reset before paint;
  a passive effect can race with immediate user input in browser tests.
- Do not put provider requests directly in effects. User actions call the orchestrator or adapter.
- A deliberately ignored promise must still handle expected failure inside the called function.

## Data Access

There is no server-state cache. Configuration and history are local IndexedDB data exposed through
repositories. Reload after a successful mutation and surface an actionable UI error on failure.

## Common Mistakes

- Recreating adapters/repositories on render, which breaks stable dependencies and in-flight work.
- Resetting a newly selected configuration in a passive effect after the user has started typing.
- Exporting hooks from a component-only Fast Refresh module and silencing the lint warning.

## Quality Check

- `npm run lint` has no hook or Fast Refresh suppressions.
- Effects have complete dependencies and return cleanup where they own resources.
- No component effect serializes a full `ModelConfig` or logs repository values.
