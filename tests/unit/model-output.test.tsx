import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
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

  it('unwraps JSON code fences and rejects incomplete JSON', () => {
    expect(parseModelJson('```json\n[{"name":"A"}]\n```')?.kind).toBe('array');
    expect(parseModelJson('{"name":')).toBeNull();
  });

  it('extracts fenced JSON from surrounding prose and prefers it over inline noise', () => {
    const output = parseModelJson(
      '说明中的示例 [1, 2]\n``` JSON \r\n{"name":"正式结果","note":"包含 } 和 [ 字符"}\r\n```\n以上是识别结果。',
    );

    expect(output).toEqual({
      entries: [
        { key: 'name', value: { kind: 'string', value: '正式结果' } },
        { key: 'note', value: { kind: 'string', value: '包含 } 和 [ 字符' } },
      ],
      kind: 'object',
    });
    expect(parseModelJson('前言\n```\n[{"name":"无语言围栏"}]\n```\n补充')?.kind).toBe('array');
  });

  it('extracts inline JSON after invalid bracket noise', () => {
    const output = parseModelJson('识别 [结果未闭合，噪声 {不是 JSON}；最终：{"name":"A"}。');

    expect(output).toEqual({
      entries: [{ key: 'name', value: { kind: 'string', value: 'A' } }],
      kind: 'object',
    });
  });

  it('keeps ordinary, non-JSON fenced, and incomplete mixed content as raw text', () => {
    expect(parseModelJson('普通说明 [不是 JSON]')).toBeNull();
    expect(parseModelJson('```text\n没有结构化内容\n```')).toBeNull();
    expect(parseModelJson('识别结果：{"name":')).toBeNull();
  });

  it('accepts only JSON whitespace and safely rejects excessive nesting', () => {
    expect(parseModelJson(' \t\r\n{"ok":true}\n')).not.toBeNull();
    expect(parseModelJson('{\u00a0"ok":true}')).toBeNull();
    expect(parseModelJson(`${'['.repeat(30)}0${']'.repeat(30)}`)).toBeNull();
  });

  it('preserves empty, escaped, primitive, and exponent JSON values', () => {
    expect(parseModelJson('{}')).toEqual({ entries: [], kind: 'object' });
    expect(parseModelJson('[]')).toEqual({ items: [], kind: 'array' });
    expect(parseModelJson('["a\\nb",1.2e+3,false,null]')).toMatchObject({
      kind: 'array',
      items: [
        { kind: 'string', value: 'a\nb' },
        { kind: 'number', value: '1.2e+3' },
        { kind: 'boolean', value: false },
        { kind: 'null' },
      ],
    });
  });

  it('renders object arrays with inferred table columns', () => {
    render(<ModelOutput emptyText="暂无输出" text='[{"name":"A","score":98},{"name":"B","active":true}]' />);

    expect(screen.getByRole('button', { name: '表格' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('2 行')).toBeInTheDocument();
    const table = screen.getByRole('table', { name: 'JSON 对象数组表格' });
    expect(within(table).getByRole('columnheader', { name: 'name' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'score' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'active' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: '序号' })).toBeInTheDocument();
    expect(within(table).getByRole('rowheader', { name: '1' })).toBeInTheDocument();
    expect(within(table).getByText('A')).toBeInTheDocument();
    expect(within(table).getAllByText('—')).toHaveLength(2);
  });

  it('switches between the semantic table and unchanged provider text', async () => {
    const user = userEvent.setup();
    const text = '识别结果如下：\n```json\n{"id":9007199254740993}\n```\n请核对。';
    render(<ModelOutput emptyText="暂无输出" text={text} />);

    await user.click(screen.getByRole('button', { name: '原文' }));
    expect(screen.getByLabelText('JSON 原文').textContent).toBe(text);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '表格' }));
    expect(screen.getByRole('table', { name: 'JSON 对象字段表格' })).toBeInTheDocument();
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
