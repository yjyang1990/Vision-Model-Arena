export interface NormalizedEndpoint {
  baseUrl: string;
  origin: string;
}

export class EndpointValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EndpointValidationError';
  }
}

export function normalizeEndpoint(input: string): NormalizedEndpoint {
  let parsed: URL;
  try {
    parsed = new URL(input.trim());
  } catch {
    throw new EndpointValidationError('请输入有效的 API Base URL');
  }

  if (parsed.protocol !== 'https:') {
    throw new EndpointValidationError('API Base URL 必须使用 HTTPS');
  }
  if (parsed.username || parsed.password) {
    throw new EndpointValidationError('API Base URL 不能包含用户名或密码');
  }
  if (parsed.hash) {
    throw new EndpointValidationError('API Base URL 不能包含片段标识');
  }

  const normalizedPath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
  const baseUrl = `${parsed.origin}${normalizedPath}${parsed.search}`;
  return { baseUrl, origin: parsed.origin };
}

export function didOriginChange(previousBaseUrl: string, nextBaseUrl: string): boolean {
  return normalizeEndpoint(previousBaseUrl).origin !== normalizeEndpoint(nextBaseUrl).origin;
}
