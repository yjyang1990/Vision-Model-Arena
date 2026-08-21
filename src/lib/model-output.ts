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

function unwrapJsonFence(text: string): string {
  const match = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(text.trim());
  return match?.[1]?.trim() ?? text;
}

class JsonReader {
  private index = 0;

  constructor(private readonly source: string) {}

  parse(): JsonValue {
    this.skipWhitespace();
    const value = this.parseValue();
    this.skipWhitespace();
    if (this.index !== this.source.length) {
      throw new SyntaxError('JSON 包含多余内容');
    }
    return value;
  }

  private parseValue(): JsonValue {
    const character = this.source[this.index];
    if (character === '{') return this.parseObject();
    if (character === '[') return this.parseArray();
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

  private parseObject(): JsonObjectValue {
    this.consumeCharacter('{');
    this.skipWhitespace();
    const entries: JsonObjectEntry[] = [];
    if (this.consumeIf('}')) return { entries, kind: 'object' };

    while (this.index < this.source.length) {
      const key = this.parseString();
      this.skipWhitespace();
      this.consumeCharacter(':');
      this.skipWhitespace();
      entries.push({ key, value: this.parseValue() });
      this.skipWhitespace();
      if (this.consumeIf('}')) return { entries, kind: 'object' };
      this.consumeCharacter(',');
      this.skipWhitespace();
    }

    throw new SyntaxError('JSON 对象未结束');
  }

  private parseArray(): JsonArrayValue {
    this.consumeCharacter('[');
    this.skipWhitespace();
    const items: JsonValue[] = [];
    if (this.consumeIf(']')) return { items, kind: 'array' };

    while (this.index < this.source.length) {
      items.push(this.parseValue());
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
    while (/\s/.test(this.source[this.index] ?? '')) this.index += 1;
  }
}

export function parseModelJson(text: string): JsonObjectValue | JsonArrayValue | null {
  const candidate = unwrapJsonFence(text).trim();
  if (!candidate.startsWith('{') && !candidate.startsWith('[')) return null;

  try {
    const value = new JsonReader(candidate).parse();
    return value.kind === 'object' || value.kind === 'array' ? value : null;
  } catch {
    return null;
  }
}
