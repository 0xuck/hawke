import type { CheerioAPI } from 'cheerio';

export interface FontsReport { families: string[]; sizes: number[]; }

export function extractFonts($: CheerioAPI): FontsReport {
  const families = new Set<string>();
  const sizes = new Set<number>();

  const collect = (decl: string) => {
    const famMatch = /font-family\s*:\s*([^;]+)/i.exec(decl);
    if (famMatch) {
      famMatch[1].split(',').forEach((f) => {
        const cleaned = f.trim().replace(/['"]/g, '');
        if (cleaned) families.add(cleaned);
      });
    }
    const sizeMatches = decl.matchAll(/font-size\s*:\s*([0-9.]+)px/gi);
    for (const m of sizeMatches) sizes.add(Math.round(parseFloat(m[1])));
  };

  $('[style]').each((_, el) => collect($(el).attr('style') ?? ''));
  $('style').each((_, el) => collect($(el).html() ?? ''));

  return {
    families: [...families].slice(0, 20),
    sizes: [...sizes].sort((a, b) => a - b),
  };
}
