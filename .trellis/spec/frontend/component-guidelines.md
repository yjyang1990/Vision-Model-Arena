# Component Guidelines

## Component Structure

- Use named function components and a local props interface when props are non-trivial.
- Keep domain transitions in the arena reducer/orchestrator and persistence in repositories.
- Render provider output as escaped text with `white-space: pre-wrap`; never use raw HTML.
- Use the shared `Button`, `ConfirmDialog`, `ProviderIcon`, and `StatusBadge` components before
  creating another primitive.

```tsx
interface ResultCardProps {
  result: ModelResultState;
  onRetry: () => void;
}

export function ResultCard({ result, onRetry }: ResultCardProps) {
  return <article>{/* state is supplied by the arena contract */}</article>;
}
```

## Reference-led Styling

- The approved visual sources are the task's `arena-main.png` and `arena-api-config.png`.
- Preserve the light blue/white tool aesthetic, 68px header, upload/config desktop split, stable
  result-card order, and right-side configuration sheet.
- Use `https://qwen.ai/home` as a visual-language reference only: white canvas, `#f7f8fc`-class soft
  surfaces, saturated blue primary actions, 12-24px radii, weak borders, and near-zero card
  elevation. Do not copy Qwen branding, marketing layout, assets, or product copy.
- Use semantic tokens from `src/styles/index.css`; do not introduce a second token system.
- The product has no avatar, account menu, sign-in, local-mode badge, or API-key trust warning.
- Use responsive behavior to preserve the hierarchy, not to redesign it. Verify 375, 768, 1024,
  1440, and 1536x1024 viewports.

### Convention: Tailwind Is the Global Styling Pipeline

**What**: Tailwind CSS v4 is loaded once from `src/styles/index.css`. Define reusable visual values
in `:root`, expose them through `@theme inline`, and consume them with Tailwind utility classes in
components.

**Why**: A single CSS-first theme keeps shared components, feature pages, focus behavior, and the
static Vercel build visually consistent without a second runtime styling system.

```css
/* src/styles/index.css */
@import 'tailwindcss';

:root {
  --surface-soft: #f7f8fc;
  --radius-card: 20px;
}

@theme inline {
  --color-surface-soft: var(--surface-soft);
}
```

```tsx
// Component styles consume the shared contract through Tailwind.
<section className="rounded-[var(--radius-card)] bg-surface-soft" />
```

Do not add CSS Modules, CSS-in-JS, inline style objects, or another global CSS entry for product
styling.

## Accessibility

- Every field has a persistent visible label.
- Interactive targets are at least 44x44 CSS pixels; the label may provide the target for native
  checkbox controls.
- Status uses icon plus text, never color alone.
- Icon-only buttons require an `aria-label`.
- Dialogs use `aria-modal`, Escape handling, and an initial focus target.
- Streaming uses a throttled status summary in `aria-live`; never announce every token.
- Preserve the global `:focus-visible` ring and reduced-motion override.

### Convention: Capture a modal opener before applying `inert`

**What**: The shared action that opens a modal records `document.activeElement` synchronously before
the application background becomes `inert`. Dialog cleanup restores that element when it is still
connected, otherwise it focuses a stable `[data-config-sheet-fallback]` control.

**Why**: Chromium may deactivate a focused descendant as soon as an ancestor becomes `inert`. A
dialog effect that captures focus after the modal state renders can therefore record `body` instead
of the real opener.

```tsx
const openSheet = () => {
  openerRef.current = document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null;
  setOpen(true);
};

// On cleanup, after the background is interactive again:
const opener = openerRef.current;
if (opener?.isConnected) opener.focus();
else document.querySelector<HTMLElement>('[data-config-sheet-fallback]')?.focus();
```

Tests must assert background `inert`/`aria-hidden`, cyclic Tab behavior, backdrop isolation, nested
modal isolation, and focus restoration in Chromium rather than relying only on jsdom.

### Common Mistake: Scrollable content expands a CSS Grid track

**Symptom**: Empty pages fit at 375px, but an uploaded filename or populated wide JSON table makes
`document.documentElement.scrollWidth` exceed `clientWidth`.

**Cause**: Grid children default to an automatic minimum inline size. An inner `overflow-x-auto`
container cannot shrink the outer Grid item by itself.

**Fix**: Put `min-w-0` on the direct Grid card/item and keep horizontal scrolling on the innermost
table/output container.

```tsx
<section className="grid gap-4 lg:grid-cols-2">
  <article className="min-w-0">{/* inner overflow-x-auto output */}</article>
</section>
```

**Prevention**: Responsive tests must use populated long-name and wide-table fixtures at every
supported viewport and assert page-level `scrollWidth <= clientWidth`.

## Common Mistake: Treating a Magic Header as a Valid Image

**Symptom**: a broken file with a PNG signature enables the run action.

**Cause**: magic-byte validation proves format intent, not browser decodability.

**Fix**: keep the run action disabled until the preview image fires `onLoad`; on `onError`, retain an
actionable error and keep `imageReady` false. The run encoder performs a second defensive decode.

## Common Mistake: Parsing Mixed Provider Output as All-or-Nothing JSON

**Symptom**: a valid JSON object inside model explanation text or a Markdown fence is rendered only
as raw text, or an over-complex outer value is incorrectly accepted by retrying from a nested `{`
or `[`.

**Cause**: requiring the entire provider response to be JSON rejects common model output, while
blindly retrying every nested opening token can bypass depth and node limits.

**Fix**: `parseModelJson(text)` uses this order: strict whole value, first valid JSON/blank-language
fence, then the first independent valid object or array in mixed text. A balanced candidate that
fails strict parsing is skipped as one unit; scanning resumes after it, not inside it.

```ts
const parsed = parseModelJson('说明\n```json\n{"total": 2}\n```\n补充');
// parsed is the object; the raw view still receives the original full string.
```

**Prevention**: tests must cover prose around JSON, fence variants, invalid bracket noise, unchanged
raw output, large integers, and rejection of excessive nesting.

## Quality Check

- Compare populated and empty states with the approved references.
- Check keyboard focus, text/icon status, and 44px targets.
- Confirm API Key is a normal masked password input and forbidden warning copy is absent.
