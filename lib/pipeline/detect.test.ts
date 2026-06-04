import { describe, expect, it } from 'vitest';
import { isBotProtected, isLoginWall, MIN_HTML_LENGTH } from './detect';

const SHORT_CAPTCHA = `
<html><body>
<h1>Just a moment...</h1>
<p>Cloudflare is checking your browser.</p>
</body></html>
`.trim();

const LONG_NORMAL = `<html><body>${'<p>Hello world</p>'.repeat(2000)}</body></html>`;

describe('isBotProtected', () => {
  it('detects cloudflare challenge page', () => {
    expect(isBotProtected({ statusCode: 200, html: SHORT_CAPTCHA })).toBe(true);
  });

  it('detects HTTP 403', () => {
    expect(isBotProtected({ statusCode: 403, html: LONG_NORMAL })).toBe(true);
  });

  it('does not flag a long page that mentions captcha in prose', () => {
    const html = `<html><body>${'<p>Our service does not use captcha.</p>'.repeat(2000)}</body></html>`;
    expect(isBotProtected({ statusCode: 200, html })).toBe(false);
  });

  it('does not flag a normal page', () => {
    expect(isBotProtected({ statusCode: 200, html: LONG_NORMAL })).toBe(false);
  });
});

describe('isLoginWall', () => {
  const LOGIN_HTML = `
    <html><head><title>Sign in</title></head>
    <body><form><input type="password" /><button>Login</button></form></body>
    </html>`;

  it('detects login form with login-themed title', () => {
    expect(isLoginWall(LOGIN_HTML, { title: 'Sign in to Notion' })).toBe(true);
  });

  it('detects login form on a sparse page', () => {
    const sparse = '<html><body><form><input type="password" /></form><p>Hi</p></body></html>';
    expect(isLoginWall(sparse, { title: 'Welcome' })).toBe(true);
  });

  it('does not flag a normal page even with a password field in a hidden form', () => {
    const rich = `
      <html><head><title>Product page</title></head>
      <body>
      ${'<section><p>Lots of marketing content here describing features.</p></section>'.repeat(20)}
      <form><input type="password" placeholder="hidden" /></form>
      </body></html>`;
    expect(isLoginWall(rich, { title: 'Product page' })).toBe(false);
  });

  it('returns false when no password input is present', () => {
    expect(isLoginWall(LONG_NORMAL, { title: 'Some site' })).toBe(false);
  });
});

describe('MIN_HTML_LENGTH', () => {
  it('is 5000', () => {
    expect(MIN_HTML_LENGTH).toBe(5000);
  });
});
