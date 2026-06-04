import type { CheerioAPI } from 'cheerio';

export interface HeadingHierarchy {
  has_h1: boolean;
  h1_count: number;
  outline: { level: number; text: string }[];
  is_logical: boolean;
}

export function extractHeadings($: CheerioAPI): HeadingHierarchy {
  const outline: { level: number; text: string }[] = [];
  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    const tag = (el as { tagName: string }).tagName;
    const level = Number(tag[1]);
    const text = $(el).text().trim().slice(0, 100);
    outline.push({ level, text });
  });
  const h1s = outline.filter((h) => h.level === 1);

  let isLogical = true;
  for (let i = 1; i < outline.length; i++) {
    if (outline[i].level > outline[i - 1].level + 1) {
      isLogical = false;
      break;
    }
  }

  return {
    has_h1: h1s.length > 0,
    h1_count: h1s.length,
    outline,
    is_logical: isLogical,
  };
}
