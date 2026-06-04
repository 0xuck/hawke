import * as cheerio from 'cheerio';

const EVENT_HANDLER_ATTRS = ['onclick', 'onload', 'onerror', 'onmouseover', 'onmouseout', 'onfocus', 'onblur', 'onchange', 'onsubmit'];

export function strip(rawHtml: string): string {
  const $ = cheerio.load(rawHtml);
  $('script, style, noscript, svg, link[rel="preload"]').remove();

  $('*').each((_, el) => {
    if (el.type !== 'tag') return;
    const attribs = (el as { attribs?: Record<string, string> }).attribs ?? {};
    for (const key of Object.keys(attribs)) {
      if (EVENT_HANDLER_ATTRS.includes(key)) {
        delete attribs[key];
      } else if (key.startsWith('data-track') || key.startsWith('data-analytics')) {
        delete attribs[key];
      }
    }
  });

  return $.html();
}
