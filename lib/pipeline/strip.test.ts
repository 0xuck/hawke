import { describe, expect, it } from 'vitest';
import { strip } from './strip';

describe('strip', () => {
  it('removes script tags', () => {
    const out = strip('<html><body><h1>Hi</h1><script>alert(1)</script></body></html>');
    expect(out).not.toContain('<script');
    expect(out).toContain('<h1>Hi</h1>');
  });

  it('removes style tags', () => {
    const out = strip('<html><head><style>body{color:red}</style></head><body><p>X</p></body></html>');
    expect(out).not.toContain('<style');
  });

  it('removes svg tags', () => {
    const out = strip('<html><body><p>X</p><svg><path d="M0,0"/></svg></body></html>');
    expect(out).not.toContain('<svg');
  });

  it('removes noscript tags', () => {
    const out = strip('<html><body><noscript>fallback</noscript><p>X</p></body></html>');
    expect(out).not.toContain('<noscript');
  });

  it('removes preload link tags', () => {
    const out = strip('<html><head><link rel="preload" href="x.js"/></head><body><p>X</p></body></html>');
    expect(out).not.toContain('rel="preload"');
  });

  it('removes inline event handlers', () => {
    const out = strip('<html><body><button onclick="run()">X</button></body></html>');
    expect(out).not.toContain('onclick');
  });

  it('removes data-track* and data-analytics* attributes', () => {
    const out = strip('<html><body><a data-track-event="click" data-analytics-id="cta">X</a></body></html>');
    expect(out).not.toContain('data-track-event');
    expect(out).not.toContain('data-analytics-id');
  });

  it('preserves semantic HTML5 tags', () => {
    const html = '<html><body><header>H</header><main><section>S</section></main><footer>F</footer></body></html>';
    const out = strip(html);
    expect(out).toContain('<header>');
    expect(out).toContain('<main>');
    expect(out).toContain('<section>');
    expect(out).toContain('<footer>');
  });
});
