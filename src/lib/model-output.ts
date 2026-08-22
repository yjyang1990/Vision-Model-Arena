export interface JsonArrayValue {
  items: JsonValue[];
  kind: 'array';
}

export interface JsonObjectEntry {
  key: string;
  value: JsonValue;
}

export interface JsonObjectValue {
  entries: JsonObjectEntry[];
  kind: 'object';
}

export type JsonValue =
  | JsonArrayValue
  | JsonObjectValue
  | { kind: 'boolean'; value: boolean }
  | { kind: 'null' }
  | { kind: 'number'; value: string }
  | { kind: 'string'; value: string };

const MAX_JSON_DEPTH = 24;
const MAX_JSON_NODES = 5_000;
const MAX_JSON_SCAN_ATTEMPTS = 256;

function isJsonWhitespace(character: string | undefined): boolean {
  return character === ' ' || character === '\t' || character === '\r' || character === '\n';
}

function trimJsonWhitespace(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && isJsonWhitespace(text[start])) start += 1;
  while (end > start && isJsonWhitespace(text[end - 1])) end -= 1;
  return text.slice(start, end);
}

function unwrapJsonFence(text: string): string {
  const candidate = trimJsonWhitespace(text);
  const firstNewline = candidate.indexOf('\n');
  if (firstNewline < 0 || !candidate.endsWith('```')) return candidate;
  const opening = candidate.slice(0, firstNewline).trimEnd().toLowerCase();
  if (opening !== '```' && opening !== '```json') return candidate;
  const bodyWithClosingLine = candidate.slice(firstNewline + 1, -3);
  if (!bodyWithClosingLine.endsWith('\n')) return candidate;
  const body = bodyWithClosingLine.slice(0, -1);
  return body.endsWith('\r') ? body.slice(0, -1) : body;
}

class JsonReader {
  private index = 0;
  private nodeCount = 0;

  constructor(private readonly source: string) {}

  parse(): JsonValue {
    this.skipWhitespace();
    const value = this.parseValue(0);
    this.skipWhitespace();
    if (this.index !== this.source.length) {
      throw new SyntaxError('JSON 包含多余内容');
    }
    return value;
  }

  private parseValue(depth: number): JsonValue {
    if (depth > MAX_JSON_DEPTH) throw new SyntaxError('JSON 嵌套层级过深');
    this.nodeCount += 1;
    if (this.nodeCount > MAX_JSON_NODES) throw new SyntaxError('JSON 内容过于复杂');
    const character = this.source[this.index];
    if (character === '{') return this.parseObject(depth);
    if (character === '[') return this.parseArray(depth);
    if (character === '"') return { kind: 'string', value: this.parseString() };
    if (character === 't') {
      this.consumeLiteral('true');
      return { kind: 'boolean', value: true };
    }
    if (character === 'f') {
      this.consumeLiteral('false');
      return { kind: 'boolean', value: false };
    }
    if (character === 'n') {
      this.consumeLiteral('null');
      return { kind: 'null' };
    }
    return this.parseNumber();
  }

  private parseObject(depth: number): JsonObjectValue {
    this.consumeCharacter('{');
    this.skipWhitespace();
    const entries: JsonObjectEntry[] = [];
    if (this.consumeIf('}')) return { entries, kind: 'object' };

    while (this.index < this.source.length) {
      const key = this.parseString();
      this.skipWhitespace();
      this.consumeCharacter(':');
      this.skipWhitespace();
      entries.push({ key, value: this.parseValue(depth + 1) });
      this.skipWhitespace();
      if (this.consumeIf('}')) return { entries, kind: 'object' };
      this.consumeCharacter(',');
      this.skipWhitespace();
    }

    throw new SyntaxError('JSON 对象未结束');
  }

  private parseArray(depth: number): JsonArrayValue {
    this.consumeCharacter('[');
    this.skipWhitespace();
    const items: JsonValue[] = [];
    if (this.consumeIf(']')) return { items, kind: 'array' };

    while (this.index < this.source.length) {
      items.push(this.parseValue(depth + 1));
      this.skipWhitespace();
      if (this.consumeIf(']')) return { items, kind: 'array' };
      this.consumeCharacter(',');
      this.skipWhitespace();
    }

    throw new SyntaxError('JSON 数组未结束');
  }

  private parseString(): string {
    if (this.source[this.index] !== '"') throw new SyntaxError('JSON 字符串格式错误');
    const start = this.index;
    this.index += 1;
    let escaped = false;

    while (this.index < this.source.length) {
      const character = this.source[this.index];
      this.index += 1;
      if (escaped) {
        escaped = false;
      } else if (character === '\\') {
        escaped = true;
      } else if (character === '"') {
        const decoded: unknown = JSON.parse(this.source.slice(start, this.index));
        if (typeof decoded !== 'string') throw new SyntaxError('JSON 字符串格式错误');
        return decoded;
      }
    }

    throw new SyntaxError('JSON 字符串未结束');
  }

  private parseNumber(): JsonValue {
    const remainder = this.source.slice(this.index);
    const match = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(remainder);
    const value = match?.[0];
    if (!value) throw new SyntaxError('JSON 值格式错误');
    this.index += value.length;
    return { kind: 'number', value };
  }

  private consumeLiteral(literal: string): void {
    if (this.source.slice(this.index, this.index + literal.length) !== literal) {
      throw new SyntaxError('JSON 字面量格式错误');
    }
    this.index += literal.length;
  }

  private consumeCharacter(character: string): void {
    if (!this.consumeIf(character)) throw new SyntaxError(`JSON 缺少 ${character}`);
  }

  private consumeIf(character: string): boolean {
    if (this.source[this.index] !== character) return false;
    this.index += 1;
    return true;
  }

  private skipWhitespace(): void {
    while (isJsonWhitespace(this.source[this.index])) this.index += 1;
  }
}

function parseJsonCandidate(text: string): JsonObjectValue | JsonArrayValue | null {
  const candidate = trimJsonWhitespace(text);
  if (!candidate.startsWith('{') && !candidate.startsWith('[')) return null;

  try {
    const value = new JsonReader(candidate).parse();
    return value.kind === 'object' || value.kind === 'array' ? value : null;
  } catch {
    return null;
  }
}

function findJsonCandidateEnd(text: string, start: number): number | null {
  const expectedClosings: string[] = [];
  let escaped = false;
  let insideString = false;

  for (let index = start; index < text.length; index += 1) {
    const character = text[index];
    if (insideString) {
      if (escaped) {
        escaped = false;
      } else if (character === '\\') {
        escaped = true;
      } else if (character === '"') {
        insideString = false;
      }
      continue;
    }

    if (character === '"') {
      insideString = true;
    } else if (character === '{') {
      expectedClosings.push('}');
    } else if (character === '[') {
      expectedClosings.push(']');
    } else if (character === '}' || character === ']') {
      if (expectedClosings.at(-1) !== character) return null;
      expectedClosings.pop();
      if (expectedClosings.length === 0) return index + 1;
    }
  }

  return null;
}

function findEmbeddedJson(text: string): JsonObjectValue | JsonArrayValue | null {
  let attempts = 0;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character !== '{' && character !== '[') continue;
    attempts += 1;
    if (attempts > MAX_JSON_SCAN_ATTEMPTS) return null;

    const end = findJsonCandidateEnd(text, index);
    if (end === null) continue;
    const parsed = parseJsonCandidate(text.slice(index, end));
    if (parsed) return parsed;
    index = end - 1;
  }

  return null;
}

function* jsonFenceBodies(text: string): Iterable<string> {
  const fencePattern = /```[ \t]*(?:json)?[ \t]*\r?\n([\s\S]*?)(?:(?:\r?\n)[ \t]*```|$)/gi;
  for (const match of text.matchAll(fencePattern)) {
    const body = match[1];
    if (body !== undefined) yield body;
  }
}

export function parseModelJson(text: string): JsonObjectValue | JsonArrayValue | null {
  const direct = parseJsonCandidate(unwrapJsonFence(text));
  if (direct) return direct;

  for (const body of jsonFenceBodies(text)) {
    const fenced = findEmbeddedJson(body);
    if (fenced) return fenced;
  }

  return findEmbeddedJson(text);
}
