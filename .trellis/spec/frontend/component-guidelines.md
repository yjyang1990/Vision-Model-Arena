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
- Use semantic tokens from `src/styles/index.css`; do not introduce a second token system.
- The product has no avatar, account menu, sign-in, local-mode badge, or API-key trust warning.
- Use responsive behavior to preserve the hierarchy, not to redesign it. Verify 375, 768, 1024,
  1440, and 1536x1024 viewports.

## Accessibility

- Every field has a persistent visible label.
- Interactive targets are at least 44x44 CSS pixels; the label may provide the target for native
  checkbox controls.
- Status uses icon plus text, never color alone.
- Icon-only buttons require an `aria-label`.
- Dialogs use `aria-modal`, Escape handling, and an initial focus target.
- Streaming uses a throttled status summary in `aria-live`; never announce every token.
- Preserve the global `:focus-visible` ring and reduced-motion override.

## Common Mistake: Treating a Magic Header as a Valid Image

**Symptom**: a broken file with a PNG signature enables the run action.

**Cause**: magic-byte validation proves format intent, not browser decodability.

**Fix**: keep the run action disabled until the preview image fires `onLoad`; on `onError`, retain an
actionable error and keep `imageReady` false. The run encoder performs a second defensive decode.

## Quality Check

- Compare populated and empty states with the approved references.
- Check keyboard focus, text/icon status, and 44px targets.
- Confirm API Key is a normal masked password input and forbidden warning copy is absent.
