import { ErrorCode } from '@/lib/errors';

export function errorTitle(code: string): string {
  switch (code) {
    case ErrorCode.INVALID_URL:           return 'Invalid URL';
    case ErrorCode.UNREACHABLE_URL:       return "Couldn't reach the URL";
    case ErrorCode.BOT_PROTECTION:        return 'Site is bot-protected';
    case ErrorCode.LOGIN_WALL:            return 'Login required';
    case ErrorCode.CONTENT_TOO_SPARSE:    return "Couldn't load enough content";
    case ErrorCode.SCRAPE_TIMEOUT:        return 'Site too slow';
    case ErrorCode.FIRECRAWL_API_ERROR:   return 'Scraping service unavailable';
    case ErrorCode.CLAUDE_API_ERROR:      return 'Analysis service unavailable';
    case ErrorCode.CLAUDE_RATE_LIMIT:     return 'Rate limit reached';
    case ErrorCode.CLAUDE_SCHEMA_INVALID: return 'Unexpected analyzer response';
    case ErrorCode.PIPELINE_TIMEOUT:      return 'Analysis took too long';
    default:                              return 'Something went wrong';
  }
}
