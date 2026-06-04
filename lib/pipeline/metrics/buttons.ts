import type { CheerioAPI } from 'cheerio';

export interface ButtonsReport { variants: number; styles: string[]; }

export function extractButtons($: CheerioAPI): ButtonsReport {
  const signatures = new Map<string, number>();
  $('button, [role="button"], a.btn, a.button').each((_, el) => {
    const sig = ((($(el).attr('class') ?? '') + '|' + ($(el).attr('style') ?? '')).trim());
    if (!sig || sig === '|') return;
    signatures.set(sig, (signatures.get(sig) ?? 0) + 1);
  });
  return {
    variants: signatures.size,
    styles: [...signatures.keys()].slice(0, 10),
  };
}
