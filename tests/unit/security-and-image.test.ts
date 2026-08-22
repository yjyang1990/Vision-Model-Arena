import { webcrypto } from 'node:crypto';
import { Buffer } from 'node:buffer';

import { beforeAll, describe, expect, it, vi } from 'vitest';

import { encodeImageFile } from '@/lib/image';
import { didOriginChange, normalizeEndpoint } from '@/infrastructure/security/endpoints';
import { sanitizeProviderError } from '@/infrastructure/providers/errors';
import { connectionTestImage } from '@/infrastructure/providers/test-image';

describe('security and image boundaries', () => {
  beforeAll(() => {
    Object.defineProperty(globalThis, 'crypto', { configurable: true, value: webcrypto });
  });

  it('normalizes HTTPS endpoints without guessing provider paths', () => {
    expect(normalizeEndpoint('https://api.example.test/v1///')).toEqual({
      baseUrl: 'https://api.example.test/v1',
      origin: 'https://api.example.test',
    });
    expect(didOriginChange('https://api.example.test/v1', 'https://api.example.test/v2')).toBe(
      false,
    );
    expect(didOriginChange('https://api.example.test/v1', 'https://other.example.test/v1')).toBe(
      true,
    );
    expect(() => normalizeEndpoint('http://api.example.test')).toThrow('必须使用 HTTPS');
  });

  it('reads and encodes a selected image once per run', async () => {
    const bytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0,
    ]);
    const arrayBuffer = vi.fn(() => Promise.resolve(bytes.buffer));
    const file = {
      name: 'test.png',
      size: bytes.byteLength,
      type: 'image/png',
      arrayBuffer,
    } as unknown as File;
    const snapshot = await encodeImageFile(file);

    expect(arrayBuffer).toHaveBeenCalledTimes(1);
    expect(snapshot.mediaType).toBe('image/png');
    expect(snapshot.dataUrl).toBe(`data:image/png;base64,${snapshot.base64Payload}`);
    expect(snapshot.fingerprint).toHaveLength(64);
  });

  it('uses a provider-compatible visual payload for connection tests', () => {
    const bytes = Buffer.from(connectionTestImage.base64Payload, 'base64');

    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(bytes.readUInt32BE(16)).toBe(200);
    expect(bytes.readUInt32BE(20)).toBe(200);
    expect(connectionTestImage.dataUrl).toBe(
      `data:image/png;base64,${connectionTestImage.base64Payload}`,
    );
  });

  it('distinguishes explicit CORS text from no-response browser failures and redacts keys', () => {
    expect(sanitizeProviderError(new TypeError('Failed to fetch')).code).toBe('cors_or_network');
    expect(
      sanitizeProviderError({
        name: 'APIConnectionError',
        message: 'Connection error.',
        cause: new TypeError('Failed to fetch'),
      }).code,
    ).toBe('cors_or_network');
    expect(sanitizeProviderError({ status: 400, message: 'CORS origin rejected' }).code).toBe(
      'cors_blocked',
    );
    const safe = sanitizeProviderError(
      new Error('request failed with test-secret-key-123456'),
      ['test-secret-key-123456'],
    );
    expect(safe.message).not.toContain('test-secret-key-123456');
  });
});
