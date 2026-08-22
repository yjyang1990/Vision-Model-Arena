import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { listOfficialModelCandidates } from '@/core/official-model-catalog';
import { ModelIdCombobox } from '@/features/model-config/ModelIdCombobox';

function ComboboxHarness() {
  const [value, setValue] = useState('');
  return (
    <>
      <label htmlFor="model-id">模型 ID</label>
      <ModelIdCombobox
        candidates={listOfficialModelCandidates('openai')}
        describedBy={undefined}
        inputRef={() => undefined}
        invalid={false}
        value={value}
        onBlur={() => undefined}
        onChange={setValue}
        onSelectCandidate={() => undefined}
      />
      <button type="button">下一项</button>
    </>
  );
}

describe('ModelIdCombobox', () => {
  it('supports exact free-input search, Enter selection, Escape, and Tab', async () => {
    const user = userEvent.setup();
    render(<ComboboxHarness />);
    const input = screen.getByRole('combobox', { name: '模型 ID' });

    await user.click(input);
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(input).toHaveAttribute('aria-controls');
    await user.type(input, 'gpt-4.1-mini-2025-04-14');
    const snapshot = screen.getByRole('option', { name: /gpt-4.1-mini-2025-04-14/ });
    expect(snapshot).toHaveTextContent('Snapshot');
    expect(input).toHaveAttribute('aria-activedescendant', snapshot.id);
    await user.keyboard('{Enter}');
    expect(input).toHaveValue('gpt-4.1-mini-2025-04-14');
    expect(input).toHaveAttribute('aria-expanded', 'false');

    await user.clear(input);
    await user.type(input, 'gpt-4o');
    await user.keyboard('{ArrowDown}');
    expect(input.getAttribute('aria-activedescendant')).toContain('gpt-4o-');
    await user.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(input).toHaveValue('gpt-4o');

    await user.click(input);
    await user.tab();
    expect(input).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: '下一项' })).toHaveFocus();
  });
});
