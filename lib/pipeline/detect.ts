import * as cheerio from 'cheerio';

export const MIN_HTML_LENGTH = 5000;
const BOT_SIGNATURES = /just a moment|attention required|cloudflare|hcaptcha|cf-browser-verification|recaptcha challenge/i;
const LOGIN_TITLE_HINTS = /sign in|log in|login|authenticate/i;

export function isBotProtected(res: { statusCode: number; html: string }): boolean {
  if (res.statusCode === 403) return true;
  return BOT_SIGNATURES.test(res.html) && res.html.length < 20_000;
}

export function isLoginWall(html: string, meta: { title?: string | null }): boolean {
  const $ = cheerio.load(html);
  const hasPasswordInput = $('input[type="password"]').length > 0;
  if (!hasPasswordInput) return false;
  const titleHints = LOGIN_TITLE_HINTS.test(meta.title ?? '');
  const bodyText = $('body').text().trim();
  const sparseContent = bodyText.length < 500;
  return titleHints || sparseContent;
}
