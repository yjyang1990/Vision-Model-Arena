import { cn } from '@/lib/cn';
import {
  parseModelJson,
  type JsonArrayValue,
  type JsonObjectValue,
  type JsonValue,
} from '@/lib/model-output';

interface ModelOutputProps {
  className?: string;
  emptyText: string;
  text: string;
}

function isJsonObject(value: JsonValue): value is JsonObjectValue {
  return value.kind === 'object';
}

function JsonValueCell({ value }: { value: JsonValue }) {
  if (value.kind === 'object' || value.kind === 'array') {
    return <JsonTable value={value} />;
  }
  if (value.kind === 'null') {
    return <span className="font-mono text-xs italic text-muted">null</span>;
  }
  if (value.kind === 'boolean') {
    return (
      <span className="rounded-full bg-accent-soft px-2 py-1 font-mono text-xs text-accent">
        {String(value.value)}
      </span>
    );
  }
  return (
    <span className={cn('whitespace-pre-wrap break-words', value.kind === 'number' && 'font-mono tabular-nums')}>
      {value.value}
    </span>
  );
}

function ObjectTable({ value }: { value: JsonObjectValue }) {
  if (value.entries.length === 0) {
    return <p className="px-3 py-2 text-sm text-muted">空对象</p>;
  }

  return (
    <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
      <caption className="sr-only">JSON 对象字段表格</caption>
      <thead>
        <tr className="bg-surface-soft text-xs text-muted">
          <th className="w-36 border-b border-r border-line px-3 py-2 font-semibold" scope="col">字段</th>
          <th className="border-b border-line px-3 py-2 font-semibold" scope="col">值</th>
        </tr>
      </thead>
      <tbody>
        {value.entries.map((entry, index) => (
          <tr className="align-top even:bg-surface-soft/50" key={`${entry.key}-${index}`}>
            <th className="border-b border-r border-line px-3 py-2.5 font-mono text-xs font-semibold text-ink last:border-b-0" scope="row">
              {entry.key}
            </th>
            <td className="min-w-48 border-b border-line px-3 py-2.5 last:border-b-0">
              <JsonValueCell value={entry.value} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function getObjectColumns(rows: JsonObjectValue[]): string[] {
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const entry of row.entries) {
      if (!seen.has(entry.key)) {
        seen.add(entry.key);
        columns.push(entry.key);
      }
    }
  }
  return columns;
}

function ObjectArrayTable({ rows }: { rows: JsonObjectValue[] }) {
  const columns = getObjectColumns(rows);
  if (columns.length === 0) return <IndexedArrayTable value={{ items: rows, kind: 'array' }} />;

  return (
    <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
      <caption className="sr-only">JSON 对象数组表格</caption>
      <thead>
        <tr className="bg-surface-soft text-xs text-muted">
          {columns.map((column) => (
            <th className="min-w-32 border-b border-r border-line px-3 py-2 font-semibold last:border-r-0" key={column} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr className="align-top even:bg-surface-soft/50" key={rowIndex}>
            {columns.map((column) => {
              const entry = row.entries.find((candidate) => candidate.key === column);
              return (
                <td className="max-w-96 border-b border-r border-line px-3 py-2.5 last:border-r-0" key={column}>
                  {entry ? <JsonValueCell value={entry.value} /> : <span className="text-muted">—</span>}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function IndexedArrayTable({ value }: { value: JsonArrayValue }) {
  return (
    <table className="min-w-full border-separate border-spacing-0 text-left text-sm">
      <caption className="sr-only">JSON 数组表格</caption>
      <thead>
        <tr className="bg-surface-soft text-xs text-muted">
          <th className="w-16 border-b border-r border-line px-3 py-2 text-center font-semibold" scope="col">序号</th>
          <th className="border-b border-line px-3 py-2 font-semibold" scope="col">值</th>
        </tr>
      </thead>
      <tbody>
        {value.items.map((item, index) => (
          <tr className="align-top even:bg-surface-soft/50" key={index}>
            <th className="border-b border-r border-line px-3 py-2.5 text-center font-mono text-xs font-medium text-muted" scope="row">
              {index + 1}
            </th>
            <td className="min-w-48 border-b border-line px-3 py-2.5">
              <JsonValueCell value={item} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function JsonTable({ value }: { value: JsonObjectValue | JsonArrayValue }) {
  if (value.kind === 'object') {
    return <div className="overflow-x-auto rounded-[12px] border border-line bg-white"><ObjectTable value={value} /></div>;
  }
  if (value.items.length === 0) {
    return <p className="rounded-[12px] border border-line bg-white px-3 py-2 text-sm text-muted">空数组</p>;
  }

  const objectRows = value.items.filter(isJsonObject);
  return (
    <div className="overflow-x-auto rounded-[12px] border border-line bg-white">
      {objectRows.length === value.items.length ? (
        <ObjectArrayTable rows={objectRows} />
      ) : (
        <IndexedArrayTable value={value} />
      )}
    </div>
  );
}

export function ModelOutput({ className, emptyText, text }: ModelOutputProps) {
  const parsedJson = text ? parseModelJson(text) : null;

  if (parsedJson) {
    const summary = parsedJson.kind === 'array' ? `${parsedJson.items.length} 行` : `${parsedJson.entries.length} 个字段`;
    return (
      <div className="overflow-hidden rounded-[14px] border border-line bg-surface-soft">
        <div className="flex items-center justify-between border-b border-line px-3 py-2">
          <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-accent">JSON 表格</span>
          <span className="text-xs text-muted">{summary}</span>
        </div>
        <div aria-label="JSON 表格结果" className={cn('overflow-auto p-3', className)}>
          <JsonTable value={parsedJson} />
        </div>
      </div>
    );
  }

  return (
    <pre
      aria-label="模型输出"
      className={cn('overflow-auto whitespace-pre-wrap break-words font-sans text-sm leading-6 text-ink', className)}
    >
      {text || emptyText}
    </pre>
  );
}
