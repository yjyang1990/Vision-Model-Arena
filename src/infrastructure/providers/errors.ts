import type { ProviderErrorCode, SafeProviderError } from '@/core/arena/types';
import type { ConnectionStatus } from '@/core/model-config';

interface ErrorLike {
  message?: unknown;
  status?: unknown;
  name?: unknown;
  cause?: unknown;
}

function readErrorLike(error: unknown): ErrorLike {
  return typeof error === 'object' && error !== null ? error : {};
}

function cleanMessage(message: string, secrets: readonly string[]): string {
  let sanitized = message.replace(/[\r\n\t]+/g, ' ').trim();
  for (const secret of secrets) {
    if (secret.length > 0) {
      sanitized = sanitized.split(secret).join('[已隐藏]');
    }
  }
  return sanitized.slice(0, 240) || '模型服务返回了未知错误';
}

function classifyCode(status: number | null, message: string, name: string): ProviderErrorCode {
  const normalized = message.toLowerCase();
  if (/AbortError|APIUserAbortError/.test(name)) return 'cancelled';
  if (/cors/.test(normalized) && !/network|fetch/.test(normalized)) return 'cors_blocked';
  if (
    status === null &&
    (/TypeError|APIConnectionError/.test(name) ||
      /failed to fetch|network error|connection error/.test(normalized))
  ) {
    return 'cors_or_network';
  }
  if (status === 401 || status === 403) return 'invalid_key';
  if (status === 404 || /model.+not found|unknown model/.test(normalized)) {
    return 'model_unavailable';
  }
  if (status === 429) return 'rate_limited';
  if (status !== null && status >= 400 && status < 500) return 'protocol_mismatch';
  return 'provider_error';
}

export function sanitizeProviderError(
  error: unknown,
  secrets: readonly string[] = [],
): SafeProviderError {
  const errorLike = readErrorLike(error);
  const causeLike = readErrorLike(errorLike.cause);
  const rawMessage = typeof errorLike.message === 'string' ? errorLike.message : String(error);
  const causeMessage = typeof causeLike.message === 'string' ? causeLike.message : '';
  const status = typeof errorLike.status === 'number' ? errorLike.status : null;
  const name = typeof errorLike.name === 'string' ? errorLike.name : '';
  const causeName = typeof causeLike.name === 'string' ? causeLike.name : '';
  const message = cleanMessage(
    causeMessage.length > 0 ? `${rawMessage}: ${causeMessage}` : rawMessage,
    secrets,
  );
  const code = classifyCode(status, message, `${name} ${causeName}`);
  return {
    code,
    message,
    httpStatus: status,
    retryable: code === 'rate_limited' || code === 'cors_or_network' || code === 'provider_error',
  };
}

export function toConnectionStatus(error: SafeProviderError | null): ConnectionStatus {
  if (error === null) return 'protocol_mismatch';
  if (error.code === 'provider_error') return 'protocol_mismatch';
  if (error.code === 'cancelled') return 'timeout';
  return error.code;
}
