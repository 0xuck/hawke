import { ErrorCode, PipelineError, USER_MESSAGES } from '@/lib/errors';

const PRIVATE_HOSTS = new Set([
  'localhost', '127.0.0.1', '0.0.0.0', '::1',
  'metadata.google.internal', 'metadata.goog',
]);

function isPrivateIp(hostname: string): boolean {
  if (PRIVATE_HOSTS.has(hostname)) return true;
  if (/^127\./.test(hostname)) return true;               // loopback range
  if (/^10\./.test(hostname)) return true;                 // 10.0.0.0/8
  if (/^192\.168\./.test(hostname)) return true;           // 192.168.0.0/16
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) return true; // 172.16-31.x.x
  if (/^169\.254\./.test(hostname)) return true;           // link-local / cloud metadata
  if (/^0\./.test(hostname)) return true;                  // 0.0.0.0/8
  return false;
}

export function validateAndNormalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new PipelineError(ErrorCode.INVALID_URL, USER_MESSAGES[ErrorCode.INVALID_URL]);
  }
  const candidate = /^[a-z]+:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new PipelineError(ErrorCode.INVALID_URL, USER_MESSAGES[ErrorCode.INVALID_URL]);
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new PipelineError(ErrorCode.INVALID_URL, USER_MESSAGES[ErrorCode.INVALID_URL]);
  }
  if (!url.hostname || !url.hostname.includes('.')) {
    throw new PipelineError(ErrorCode.INVALID_URL, USER_MESSAGES[ErrorCode.INVALID_URL]);
  }
  if (isPrivateIp(url.hostname)) {
    throw new PipelineError(ErrorCode.INVALID_URL, "Local or private URLs can't be analyzed.");
  }
  return url.toString();
}
