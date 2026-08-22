import type { ImageRunSnapshot, SupportedImageMediaType } from '@/core/arena/types';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const supportedMediaTypes = new Set<SupportedImageMediaType>([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export class ImageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageValidationError';
  }
}

export function detectImageMediaType(bytes: Uint8Array): SupportedImageMediaType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateImageBytes(file: File, bytes: Uint8Array): SupportedImageMediaType {
  if (file.size === 0) {
    throw new ImageValidationError('图片文件为空');
  }
  if (file.size > MAX_IMAGE_BYTES) {
    throw new ImageValidationError('图片不能超过 5 MB');
  }
  if (!supportedMediaTypes.has(file.type as SupportedImageMediaType)) {
    throw new ImageValidationError('仅支持 JPEG、PNG 或 WebP 图片');
  }
  const detected = detectImageMediaType(bytes);
  if (detected === null || detected !== file.type) {
    throw new ImageValidationError('图片格式与文件内容不一致');
  }
  return detected;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function assertImageDecodable(file: File): Promise<void> {
  if (typeof createImageBitmap !== 'function') {
    return;
  }
  try {
    const bitmap = await createImageBitmap(file);
    bitmap.close();
  } catch {
    throw new ImageValidationError('图片无法解码，请选择有效图片');
  }
}

export async function encodeImageFile(file: File): Promise<ImageRunSnapshot> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const mediaType = validateImageBytes(file, bytes);
  await assertImageDecodable(file);
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const base64Payload = bytesToBase64(bytes);
  return {
    mediaType,
    base64Payload,
    dataUrl: `data:${mediaType};base64,${base64Payload}`,
    fingerprint: bytesToHex(new Uint8Array(digest)),
  };
}

export function formatFileSize(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(bytes >= 1024 * 1024 ? 1 : 2)} MB`;
}
