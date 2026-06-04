import { ErrorCode, PipelineError, USER_MESSAGES } from '@/lib/errors';

const PRIVATE_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1']);

function isPrivateIp(hostname: string): boolean {
  if (PRIVATE_HOSTS.has(hostname)) return true;
  if (/^10\./.test(hostname)) return true;
  if (/^192\.168\./.test(hostname)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) return true;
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
