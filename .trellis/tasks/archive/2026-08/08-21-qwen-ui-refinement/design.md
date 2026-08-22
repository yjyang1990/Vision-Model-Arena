# Qwen-inspired UI Refinement Design

## Design Direction

The current token system is the baseline, not the problem. The redesign concentrates visual emphasis on the next executable action and makes blocked/empty states useful.

| Layer | Keep | Refine |
| --- | --- | --- |
| Canvas and surfaces | White canvas, `#f7f8fc` soft areas, low elevation | Reduce outer-card emphasis only where grouping remains obvious |
| Primary action | Saturated blue, white text, pill/high-radius button | Reserve it for the next action that can actually be taken |
| Arena structure | Upload/config desktop split and ordered results | Add first-use readiness guidance inside the existing configuration card |
| Model selection | Existing readiness rules and selected order | Controlled popover with one interaction model per row |
| Configuration | Right-side sheet, persistent labels, sticky footer | Full modal isolation and clearer compact model identity |
| History | Centered list/empty-state container | Add a return-to-Arena action and suppress dead controls when empty |
| Mobile | Upload → configuration → results; full-screen sheet | Deliberate short brand, named icon navigation, unambiguous tabs |

## Experience Flow

```text
fewer than 2 ready models
  -> readiness panel + Configure models
  -> model sheet (background isolated)
  -> at least 2 ready models
  -> choose/upload image + adjust prompt
  -> Run comparison
  -> streaming/completed result cards
  -> history
  -> Start another comparison
```

The sequence is not implemented as a wizard. It is derived from existing state and rendered inline so experienced users retain the one-screen workflow.

## Component Boundaries

### `AppShell`

- Preserve the 68px sticky header and desktop navigation.
- Add a persistent accessible name to the history link.
- Render a deliberate short visible brand below `sm`, while the homepage link keeps the full accessible name.
- Provide a stable application-content boundary that can become `inert` while a modal layer is active; do not make the header a special exception.

### `ArenaPage`

- Keep orchestration, prompt, upload, selected IDs, and run state where they are.
- Derive a readiness summary from the existing `getModelReadiness` results: ready count, required count, and first actionable unready config.
- Render an inline readiness panel only while fewer than two models are ready. The panel owns the primary `配置模型` action; `开始识别` remains present but visually subordinate while disabled.
- Replace the current `<details>` block with an extracted `ModelPicker` feature component. The parent owns selected IDs and the configuration callback; the picker owns only open/focus state.
- Remove the duplicate native file control from sequential focus/accessibility exposure while retaining programmatic file selection and byte/decode validation.

### `ModelPicker`

Recommended interface:

```ts
interface ModelPickerProps {
  configs: ModelConfig[];
  selectedIds: string[];
  onSelectionChange: (ids: string[]) => void;
  onConfigure: (configId: string | null) => void;
}
```

- Ready rows: checkbox/pressed selection, Provider identity, display name, and ready status.
- Unready rows: Provider identity, display name, specific reason, and one `配置` button; no disabled checkbox.
- Trigger: reports selected/ready count and `aria-expanded`/`aria-controls`.
- Behavior: Escape and outside click close; focus returns to trigger; opening configuration closes the popover before the modal layer mounts.
- Layout: anchored desktop popover; on narrow mobile widths, use a viewport-bounded panel within the configuration card rather than a clipped absolute surface.

### `ModelConfigSheet`

- Keep the existing form state, repositories, validation, connection testing, and nested confirmation dialogs.
- Make the backdrop `fixed inset-0` at the overlay layer; do not leave a 424px header strip interactive.
- Keep the sheet at `sm:top-[68px]` if desired, but the overlay remains behind the sheet and above the entire application header.
- Apply `inert` and an assistive-technology hiding mechanism to the application content while the top modal is open. Nested `ConfirmDialog` becomes the top modal without making the sheet permanently inert after it closes.
- Preserve body scroll lock, Escape, initial close-button focus, cyclic Tab behavior, and focus restoration.
- Compact model tabs keep full `aria-label` and `title`; visible content adds Provider/status differentiation where space allows.

### `HistoryPage`

- Preserve list, export, clear, error recovery, and confirmation behavior.
- Empty state adds a shared-button-styled link to `/` labelled `开始一次对比`.
- When the list is empty, omit or strongly demote disabled export/clear controls; when populated, keep the current toolbar.

### Results and history detail

- Do not change parsing or persistence contracts.
- Use the deterministic Playwright Provider fixtures to render and visually inspect streaming, success, partial failure, truncation, wide JSON, raw view, and history detail.
- Make only evidence-backed class/layout fixes discovered during that populated-state pass.

## State and Data Contracts

- No new persisted state.
- No IndexedDB version change or data migration.
- `getModelReadiness` remains the single source for ready/unready status and reasons.
- Selected model order, run snapshot, Provider requests, result state, output text, copied raw text, evaluation, and history remain unchanged.
- Popover open state and readiness-panel presentation are ephemeral UI state only.

## Accessibility Contracts

- Every icon-only link/button has a stable accessible name at every breakpoint.
- Exactly one semantic upload action is exposed.
- The model picker trigger exposes expanded state and owns a labelled popup.
- Background content is not reachable while the configuration dialog or a nested confirmation dialog is modal.
- Closing popover/dialog returns focus to the element that opened it.
- Existing 44px target, visible focus, live-region, error association, masked API Key, and reduced-motion behavior remains intact.

## Styling Contract

```text
src/styles/index.css
  -> existing semantic tokens and global focus/motion rules

Tailwind utilities
  -> AppShell responsive labels
  -> Arena readiness panel and ModelPicker
  -> ModelConfigSheet modal layers
  -> History empty-state CTA
  -> narrow evidence-backed page/card polish
```

- Keep the single global CSS entry.
- Prefer existing semantic tokens; only add a token when at least three consumers need a genuinely new semantic role.
- Do not add a second theme, external font, runtime stylesheet, UI framework, or animation library.

## Compatibility and Rollback

- Existing browser configurations, API Keys, histories, and run snapshots remain directly readable.
- Each implementation batch can roll back independently: accessibility labels/upload semantics, readiness/picker, modal isolation, history empty state, then visual polish.
- If `inert` handling causes a regression, revert only modal isolation while retaining the current focus trap; no data rollback is needed.
- If the controlled picker causes selection drift, revert that component without reverting readiness messaging or accessibility fixes.

## Impact and Risk

- GitNexus reports LOW upstream risk for `AppShell`, `ArenaPage`, `ModelConfigSheet`, and `HistoryPage` at the current index.
- `AppShell` and `ArenaPage` reach `App` and existing UI tests, so routing, default selection, and header behavior require regression coverage.
- The highest behavioral risk is modal-layer coordination with nested confirmation dialogs.
- The highest UX risk is over-polishing into a Qwen clone; the approved boundary is visual language only, with the Arena workflow unchanged.
