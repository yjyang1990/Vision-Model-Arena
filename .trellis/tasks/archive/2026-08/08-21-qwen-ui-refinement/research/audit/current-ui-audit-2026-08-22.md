# Current UI Audit — Qwen-inspired Refinement

## Audit Scope

- Product surface: Vision Model Arena home, model picker, model configuration sheet, history empty state, and mobile home/configuration states.
- Comparator: `https://qwen.ai/home`, captured on 2026-08-22 at 1440×1024.
- Current product evidence: browser screenshots captured at 1440×1024 and 375×812, DOM snapshots, current React/Tailwind source, responsive E2E coverage, and GitNexus symbol context.
- User goal: make the arena feel calmer and more focused like Qwen while preserving the existing multi-model comparison workflow.

## Overall Verdict

The visual foundation is already close to the intended Qwen-inspired language: white canvas, `#f7f8fc`-class soft surfaces, saturated blue primary actions, large radii, weak borders, low elevation, and generous spacing. The next pass should not be another color or radius rewrite.

The remaining gap is primarily interaction hierarchy. A first-time user with no ready models sees a visually prominent disabled run button, while the actual next action is hidden behind `添加模型 → 前往配置`. Modal isolation and two mobile accessibility defects also need correction before additional polish.

## Captured Steps

| Step | Surface | Health | Evidence |
| --- | --- | --- | --- |
| 1 | Qwen home reference | Healthy comparator | `01-qwen-home-1440.png` |
| 2 | Arena home, no ready models | Needs improvement | `02-arena-home-empty-1440.png` |
| 3 | Model picker, unready models | Needs improvement | `03-arena-model-menu-1440.png` |
| 4 | Desktop model configuration, top | Mixed | `04-model-config-sheet-1440.png` |
| 5 | Desktop model configuration, lower actions | Mostly healthy | `05-model-config-sheet-bottom-1440.png` |
| 6 | History empty state | Needs improvement | `06-history-empty-1440.png` |
| 7 | Mobile Arena home | Mixed | `07-arena-home-empty-375.png` |
| 8 | Mobile model configuration | Mostly healthy | `08-model-config-sheet-375.png` |

## Confirmed Strengths

- The global semantic tokens already closely match the comparator and are consistently exposed through Tailwind.
- Upload and configuration remain visible together on desktop, preserving the core comparison workflow instead of copying Qwen's single-composer information architecture.
- The fixed upload preview area prevents image aspect ratio from changing the page geometry.
- The configuration sheet has persistent labels, a masked API Key, Escape handling, a focus trap, a sticky save footer, and a full-screen mobile layout.
- History and results share the same soft-surface, low-elevation visual language.
- Existing Playwright coverage checks 375, 768, 1024, 1440, and 1536×1024 for reachability and horizontal overflow.

## Findings

### P1 — First-use task entry is indirect

When fewer than two models are ready, the user cannot run a comparison. The home screen says `请先选择一张图片`, while the actual blocker is also that no model is ready. The only path is `添加模型`, then a disabled checkbox, then a separate `前往配置` action. The disabled `开始识别` button remains the strongest blue element on the card, so the visual hierarchy points at an unavailable action.

Evidence: `02-arena-home-empty-1440.png`, `03-arena-model-menu-1440.png`, `src/features/arena/ArenaPage.tsx:211`, and `src/features/arena/ArenaPage.tsx:325`.

Recommendation: render an inline readiness callout when fewer than two models are ready, with one primary `配置模型` action and explicit progress such as `0 / 2 个模型已就绪`. Keep `开始识别` visually secondary until all prerequisites are satisfied.

### P1 — Mobile history navigation has no accessible name

At widths below `sm`, the text `历史记录` is hidden and the icon is `aria-hidden`, leaving the navigation link unnamed in the visible accessibility tree.

Evidence: mobile DOM snapshot and `src/app/AppShell.tsx:25-37`.

Recommendation: give the link a persistent `aria-label="历史记录"`; separately shorten the visible mobile brand to avoid truncation.

### P1 — The upload control is duplicated for assistive technology

The visually hidden native file input remains keyboard/screen-reader exposed as an English `Choose File` button while a second custom Chinese upload button controls the same input.

Evidence: desktop and mobile DOM snapshots and `src/features/arena/ArenaPage.tsx:225-231`.

Recommendation: expose one semantic upload action. Keep the native input programmatically usable but remove the duplicate control from sequential focus and the accessibility tree, or make the native input the single labelled control.

### P1 — The desktop drawer is marked modal but does not fully isolate the app

The sheet uses `aria-modal="true"` and traps keyboard focus, but on desktop it starts below the 68px header while the backdrop stops 424px before the right edge. The history and model-access navigation above the sheet remains visibly undimmed and outside the blocking layer; the background app also remains in the accessibility tree.

Evidence: `04-model-config-sheet-1440.png`, `05-model-config-sheet-bottom-1440.png`, and `src/features/model-config/ModelConfigSheet.tsx:191-228,407-416`.

Recommendation: cover the full viewport with the backdrop, make the background application inert/hidden to assistive technology while the dialog is open, and keep the existing 68px sheet offset only if the header above it is also blocked and dimmed.

### P2 — Model-picker rows mix selection and repair actions

Unready items show disabled checkboxes plus a separate `前往配置` link below each row. This makes the picker taller, obscures part of the prompt, and forces the user to interpret two control models for the same item.

Evidence: `03-arena-model-menu-1440.png` and `src/features/arena/ArenaPage.tsx:329-373`.

Recommendation: use one controlled popover. Ready rows are selectable; unready rows replace the checkbox with one clear `配置` action and keep the readiness reason inline. Add Escape, outside-click, and focus-return behavior.

### P2 — History empty state is a dead end

The empty state explains when history appears but provides no way to start a comparison. Disabled export and clear controls remain in the page header even though neither is useful.

Evidence: `06-history-empty-1440.png` and `src/features/history/HistoryPage.tsx:76-112`.

Recommendation: add a primary `开始一次对比` link to the Arena and hide or visually demote unavailable history actions until data exists.

### P2 — Mobile brand and configuration tabs truncate too early

The mobile header truncates the product name, and model tabs truncate both configured names. The controls remain reachable, but the visible labels can become ambiguous when several models share a prefix.

Evidence: `07-arena-home-empty-375.png`, `08-model-config-sheet-375.png`, `src/app/AppShell.tsx:14-23`, and `src/features/model-config/ModelConfigSheet.tsx:435-465`.

Recommendation: use a deliberate short mobile product label and add provider identity/status to compact model tabs while retaining the full accessible name and horizontal scrolling.

### P3 — Additional visual changes should be targeted

The current token system already matches the comparator. Another broad palette, radius, or shadow rewrite would have low value and could introduce inconsistent pages. The useful visual work is to reduce competition between unavailable and available actions, soften outer card boundaries where structure remains clear, and align page-level spacing after the flow fixes land.

## Accessibility Evidence Limits

- Screenshots and DOM/source inspection confirm likely issues but do not prove full WCAG conformance.
- Keyboard focus trapping and visible focus were observed; screen-reader behavior was not tested with VoiceOver.
- Color contrast was not exhaustively measured for every state.
- No real provider credentials were used, so populated streaming/result/history states were not captured in this audit. Implementation verification must use deterministic locally intercepted provider fixtures.

## Recommended Delivery Order

1. Fix first-use readiness hierarchy and the two confirmed accessible-name/upload defects.
2. Replace the mixed model-picker interaction with a controlled, keyboard-safe popover.
3. Correct modal isolation without changing configuration data or persistence behavior.
4. Add the history empty-state return path and deliberate mobile labels.
5. Apply a narrow Qwen-inspired polish pass after the interaction hierarchy is stable.
6. Re-capture empty, configured, streaming, completed, JSON-table, configuration, history, and mobile states at all supported viewports.

## Post-implementation Audit

The approved refinement is implemented without a broad visual-system rewrite. The first-use hierarchy now
points to an executable configuration action, the controlled picker gives each row one clear interaction,
the configuration sheet behaves as the top modal layer, and the empty history surface returns users to the
Arena. The Qwen reference remains limited to quiet hierarchy, soft surfaces, restrained elevation, and
concentrated blue emphasis; no Qwen brand or marketing structure was copied.

Real-browser populated-state inspection uncovered two issues that the empty-state baseline could not show:

1. A long uploaded filename expanded the Arena Grid item beyond 375px.
2. A wide parsed JSON result expanded the history-detail Grid item beyond 375px.

Both were corrected at the direct Grid-item boundary with `min-w-0`; wide structured content continues to
scroll locally. The five supported viewport checks now report page `scrollWidth <= clientWidth` for the
audited states. Keyboard and accessibility-tree checks also confirm modal background isolation, predictable
focus return, stable responsive navigation names, and a single exposed upload action.

The sole remaining full-suite failure is unrelated baseline drift in the expected Doubao preset ID. It is
documented rather than folded into this UI task because Provider defaults and protocols are explicitly out
of scope.
