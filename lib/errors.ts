export const STEP_NAMES = ['scrape', 'parse', 'identity', 'content', 'uiux'] as const;
export type StepName = (typeof STEP_NAMES)[number];

export enum ErrorCode {
  INVALID_URL = 'INVALID_URL',
  UNREACHABLE_URL = 'UNREACHABLE_URL',
  BOT_PROTECTION = 'BOT_PROTECTION',
  LOGIN_WALL = 'LOGIN_WALL',
  CONTENT_TOO_SPARSE = 'CONTENT_TOO_SPARSE',
  SCRAPE_TIMEOUT = 'SCRAPE_TIMEOUT',
  FIRECRAWL_API_ERROR = 'FIRECRAWL_API_ERROR',
  CLAUDE_API_ERROR = 'CLAUDE_API_ERROR',
  CLAUDE_RATE_LIMIT = 'CLAUDE_RATE_LIMIT',
  CLAUDE_SCHEMA_INVALID = 'CLAUDE_SCHEMA_INVALID',
  PIPELINE_TIMEOUT = 'PIPELINE_TIMEOUT',
  UNKNOWN = 'UNKNOWN',
}

export const USER_MESSAGES: Record<ErrorCode, string> = {
  [ErrorCode.INVALID_URL]: "That doesn't look like a valid URL. Try something like https://example.com",
  [ErrorCode.UNREACHABLE_URL]: "We couldn't reach that URL. Check the spelling and try again.",
  [ErrorCode.BOT_PROTECTION]: "This site is bot-protected and can't be analyzed.",
  [ErrorCode.LOGIN_WALL]: "This page requires login and can't be accessed.",
  [ErrorCode.CONTENT_TOO_SPARSE]: "We couldn't load enough content from this page to analyze.",
  [ErrorCode.SCRAPE_TIMEOUT]: "This site loads too slowly; analysis cancelled.",
  [ErrorCode.FIRECRAWL_API_ERROR]: "Our scraping service is having trouble. Please try again in a moment.",
  [ErrorCode.CLAUDE_API_ERROR]: "Our analysis service is having trouble. Please try again in a moment.",
  [ErrorCode.CLAUDE_RATE_LIMIT]: "We've hit a rate limit. Please wait a minute and try again.",
  [ErrorCode.CLAUDE_SCHEMA_INVALID]: "We got an unexpected response from the analyzer. Please retry.",
  [ErrorCode.PIPELINE_TIMEOUT]: "Analysis took too long and was cancelled.",
  [ErrorCode.UNKNOWN]: "Something went wrong. Please try again.",
};

/** Compact, user-facing identity for each error shown on the error page: a stable 4-digit
 * code plus a terse reason (e.g. "Error Code: 0220 — Reason: Site too slow"). Codes are
 * grouped by phase so the number alone hints at where it failed:
 *   01xx input/URL · 02xx page access · 03xx scraper · 04xx analyzer · 05xx pipeline · 09xx unknown.
 * Keep reasons to ~3 words. */
export const ERROR_DISPLAY: Record<ErrorCode, { code: string; reason: string }> = {
  [ErrorCode.INVALID_URL]:           { code: '0100', reason: 'Invalid URL' },
  [ErrorCode.UNREACHABLE_URL]:       { code: '0101', reason: 'Site unreachable' },
  [ErrorCode.BOT_PROTECTION]:        { code: '0200', reason: 'Bot-protected site' },
  [ErrorCode.LOGIN_WALL]:            { code: '0201', reason: 'Login required' },
  [ErrorCode.CONTENT_TOO_SPARSE]:    { code: '0210', reason: 'Too little content' },
  [ErrorCode.SCRAPE_TIMEOUT]:        { code: '0220', reason: 'Site too slow' },
  [ErrorCode.FIRECRAWL_API_ERROR]:   { code: '0300', reason: 'Scraper unavailable' },
  [ErrorCode.CLAUDE_API_ERROR]:      { code: '0400', reason: 'Analyzer unavailable' },
  [ErrorCode.CLAUDE_RATE_LIMIT]:     { code: '0401', reason: 'Rate limited' },
  [ErrorCode.CLAUDE_SCHEMA_INVALID]: { code: '0410', reason: 'Bad analyzer response' },
  [ErrorCode.PIPELINE_TIMEOUT]:      { code: '0500', reason: 'Took too long' },
  [ErrorCode.UNKNOWN]:               { code: '0900', reason: 'Unexpected error' },
};

/** Resolves any code string (a known ErrorCode or anything else) to its display pair. */
export function errorDisplay(code: string): { code: string; reason: string } {
  return ERROR_DISPLAY[code as ErrorCode] ?? ERROR_DISPLAY[ErrorCode.UNKNOWN];
}

export class PipelineError extends Error {
  constructor(
    public code: ErrorCode,
    public userMessage: string = USER_MESSAGES[code],
    public step?: StepName,
    public retryable: boolean = false,
    public cause?: unknown,
  ) {
    super(`${code}: ${userMessage}`);
    this.name = 'PipelineError';
  }
}
