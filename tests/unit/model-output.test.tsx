import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ModelOutput } from '@/components/ModelOutput';
import { parseModelJson } from '@/lib/model-output';

describe('model JSON table output', () => {
  it('parses JSON without changing large integer values', () => {
    const output = parseModelJson('{"id":9007199254740993,"label":"票据"}');

    expect(output).toEqual({
      entries: [
        { key: 'id', value: { kind: 'number', value: '9007199254740993' } },
        { key: 'label', value: { kind: 'string', value: '票据' } },
      ],
      kind: 'object',
    });
  });

  it('unwraps JSON code fences and rejects prose or incomplete JSON', () => {
    expect(parseModelJson('```json\n[{"name":"A"}]\n```')?.kind).toBe('array');
    expect(parseModelJson('识别结果：{"name":"A"}')).toBeNull();
    expect(parseModelJson('{"name":')).toBeNull();
  });

  it('renders object arrays with inferred table columns', () => {
    render(<ModelOutput emptyText="暂无输出" text='[{"name":"A","score":98},{"name":"B","active":true}]' />);

    expect(screen.getByText('JSON 表格')).toBeInTheDocument();
    expect(screen.getByText('2 行')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'JSON 对象数组表格' });
    expect(within(table).getByRole('columnheader', { name: 'name' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'score' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'active' })).toBeInTheDocument();
    expect(within(table).getByText('A')).toBeInTheDocument();
    expect(within(table).getAllByText('—')).toHaveLength(2);
  });

  it('renders nested objects and arrays as nested tables', () => {
    render(<ModelOutput emptyText="暂无输出" text='{"merchant":"Cafe","items":[{"name":"Coffee","price":12.5}]}' />);

    expect(screen.getByRole('table', { name: 'JSON 对象字段表格' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'JSON 对象数组表格' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'price' })).toBeInTheDocument();
  });

  it('keeps ordinary text in the original text presentation', () => {
    render(<ModelOutput emptyText="暂无输出" text="这是普通识别结果" />);

    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByLabelText('模型输出')).toHaveTextContent('这是普通识别结果');
  });
});
