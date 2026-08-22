# Implementation Plan

## Ordered Steps

1. **Approval and development guardrails**
   - Wait for explicit approval of the latest planning summary; do not treat the original request as implementation approval.
   - Load `trellis-before-dev` and the frontend component/quality specs before product-code edits.
   - Confirm GitNexus remains fresh. Re-run upstream impact before editing every existing function/class/method; the current baseline for `AppShell`, `ArenaPage`, `ModelConfigSheet`, and `HistoryPage` is LOW.
   - Preserve the accepted audit screenshots as the before-state evidence set.

2. **Mobile navigation and upload accessibility quick wins**
   - Add a stable `历史记录` accessible name to the responsive navigation link.
   - Introduce a deliberate short mobile product label while keeping the full homepage accessible name.
   - Expose exactly one upload action; keep programmatic file input behavior and all image validation unchanged.
   - Add Testing Library assertions for accessible names, focus order, and the absence of duplicate upload controls.

3. **First-use readiness hierarchy**
   - Derive ready count and actionable blockers from existing `getModelReadiness` results.
   - Add the inline `0 / 2 个模型已就绪`-style readiness panel and primary `配置模型` action.
   - Update blocked-state copy so image and model prerequisites are both understandable.
   - Make disabled `开始识别` visually subordinate without weakening enabled/loading/pressed/focus states.
   - Cover no-config, built-in-unready, one-ready, two-ready, and config-regression states.

4. **Controlled model picker**
   - Extract `ModelPicker` from `ArenaPage` with selected IDs and callbacks supplied by the parent.
   - Implement ready selection rows and unready repair rows with one interaction model per row.
   - Add Escape, outside-click, focus-return, `aria-expanded`, and `aria-controls` behavior.
   - Close the picker before opening model configuration; preserve selected order and automatic readiness synchronization.
   - Verify desktop anchoring and 375px viewport bounds.

5. **Configuration modal isolation**
   - Expand the backdrop to the full viewport while preserving the sheet's desktop 68px top offset and mobile full-screen layout.
   - Isolate application background content for pointer, keyboard, and assistive technology navigation while the sheet is open.
   - Coordinate the sheet with nested delete/clear confirmation dialogs so only the top modal is interactive.
   - Preserve body scroll lock, Escape, initial focus, cyclic Tab behavior, close-button behavior, and focus restoration.
   - Add regression tests proving the top-right navigation cannot be focused or clicked through the open drawer.

6. **History empty state and compact identity polish**
   - Add `开始一次对比` in the empty history surface and verify it returns to `/`.
   - Hide or demote unavailable export/clear actions while there are no runs; keep the populated toolbar unchanged.
   - Improve compact model-tab identity with Provider/status information while preserving full accessible names and horizontal scrolling.

7. **Narrow Qwen-inspired polish pass**
   - Revisit outer card borders/elevation, page spacing, title hierarchy, and secondary text only after the flow changes stabilize.
   - Keep current semantic colors, system fonts, radii, and single Tailwind global entry.
   - Compare the 1440px current product against `research/audit/01-qwen-home-1440.png` for hierarchy and restraint, not content or geometry cloning.

8. **Populated-state visual and interaction verification**
   - Reuse the deterministic locally intercepted Provider fixtures; never use a real API Key or external Provider request.
   - Capture configured, image-uploaded, streaming, partial-failure, success, truncation, wide-JSON, raw-output, history-list, and history-detail states.
   - Verify 375, 768, 1024, 1440, and 1536x1024 for page overflow, text clipping, fixed-footer overlap, picker reachability, result-card ordering, and local table scrolling.
   - Run at least one full keyboard traversal and a VoiceOver smoke check for the Arena, picker, configuration sheet, and history empty state.

9. **Quality gate and scope review**
   - Run focused tests after each batch and the full command set at the end.
   - Run GitNexus `detect-changes --scope compare --base-ref main` before commit.
   - Confirm affected symbols and flows are limited to the approved UI scope; investigate any `core/`, Provider, storage, or orchestration impact.
   - Review final screenshots against every acceptance criterion before handoff.

## Validation Commands

```bash
npm run typecheck
npm run lint
npm run test:coverage
npm run build
npm run verify:dist
npm run test:e2e
git diff --check
```

GitNexus checks:

```bash
node .gitnexus/run.cjs status
node .gitnexus/run.cjs impact <symbol> --repo Vision-Model-Arena --direction upstream --include-tests
node .gitnexus/run.cjs detect-changes --repo Vision-Model-Arena --scope compare --base-ref main
```

Browser checks:

- Arena: no config, two unready defaults, one ready, two ready, image uploaded, streaming, partial failure, completed results, truncation, and JSON wide table.
- Picker: open/close, outside click, Escape, ready selection, unready configuration, and focus return.
- Configuration: desktop and mobile, nested delete/clear confirmation, scroll, sticky footer, background isolation, and focus restoration.
- History: empty CTA, populated list, export/clear controls, detail, raw/table output, and return flow.
- Viewports: 375×812, 768×900, 1024×900, 1440×900, and 1536×1024.

## Risky Files and Rollback Points

- `src/features/arena/ArenaPage.tsx`: large UI/state boundary. Extract picker presentation without moving orchestration or readiness domain rules.
- `src/features/arena/ModelPicker.tsx` (new): rollback independently if focus or selected-order behavior regresses.
- `src/features/model-config/ModelConfigSheet.tsx`: nested modal isolation is the highest-risk batch; keep a focused test matrix and an isolated rollback commit.
- `src/app/AppShell.tsx`: responsive labelling is low risk but affects all routes; test Arena and history at mobile/desktop widths.
- `src/features/history/HistoryPage.tsx`: empty-state-only changes must not alter populated export/clear behavior.
- `src/styles/index.css`: avoid broad token edits; if visual polish harms contrast or other pages, revert only the polish batch.

No database, API, image, Provider, history, or deployment rollback is required because those contracts remain unchanged.

## Pre-start Gate

- [x] Current UI, Qwen comparator, desktop, mobile, configuration, and history states were captured and inspected.
- [x] Repository evidence, related task history, frontend specs, and GitNexus impact were reviewed.
- [x] `prd.md`, `design.md`, and `implement.md` contain converged requirements, design boundaries, acceptance criteria, and validation.
- [x] No blocking product, scope, UX, compatibility, or risk decision remains in the planning artifacts.
- [x] The latest planning summary has been presented to the user.
- [x] The user has explicitly approved that summary in a subsequent message.
- [x] `trellis-before-dev` has been loaded immediately before product-code edits.

## Implementation Outcome

### Delivered

- Added a first-use readiness panel with explicit blockers and a single primary `配置模型` action.
- Replaced the native `<details>` menu with a controlled, viewport-bounded `ModelPicker` that supports
  ready selection, one repair action for unready rows, Escape/outside-click close, and focus return.
- Exposed one semantic image-upload action and added stable accessible names for the responsive brand,
  history navigation, and model-configuration entry.
- Made configuration a true modal layer: full-viewport backdrop, application `inert`/`aria-hidden`,
  nested confirmation isolation, cyclic focus containment, and opener/fallback focus restoration.
- Added Provider/readiness identity to compact configuration tabs and an actionable history empty state.
- Fixed populated-state mobile overflow by applying `min-w-0` at the Arena and history-detail Grid item
  boundaries while retaining local horizontal scrolling for wide structured output.
- Kept Provider requests, readiness rules, Arena orchestration, persistence, and IndexedDB contracts
  unchanged.

### Browser Evidence

- Inspected real-browser empty, picker, desktop/mobile configuration, configured, uploaded, streaming,
  partial-failure, completed, wide-JSON, populated history, and history-detail states.
- Verified 375x812, 768x900, 1024x900, 1440x900, and 1536x1024 picker/modal/page bounds.
- Accessibility-tree snapshots and keyboard traversal confirmed one upload action, named navigation,
  background removal while modal, nested-modal ownership, and focus return.
- Local evidence is stored under `output/playwright/qwen-ui-refinement/` and intentionally ignored by Git.
- A physical VoiceOver session was not performed; the browser accessibility tree and keyboard checks are
  automated evidence, not a claim of complete WCAG conformance.

### Validation

- `npm run typecheck`: passed.
- `npm run lint`: passed.
- `npm run test:coverage`: passed, 7 files / 51 tests.
- `npm run build`: passed.
- `npm run verify:dist`: passed.
- Task-relevant E2E suite: 19/19 passed.
- Full `npm run test:e2e`: 19/20; the sole failure is a pre-existing main-branch mismatch between the
  Doubao preset ID in `src/core/provider-presets.ts` and the expectation in `tests/e2e/config.spec.ts`.
  This task deliberately does not change Provider defaults or protocol behavior.
- `git diff --check`: passed before final task-document updates and is rerun in the final gate.
