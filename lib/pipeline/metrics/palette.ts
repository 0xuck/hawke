import type { CheerioAPI } from 'cheerio';
import { converter, differenceCiede2000, parse as parseCuloriColor } from 'culori';

const toLab = converter('lab');
const dE = differenceCiede2000();
const CLUSTER_THRESHOLD = 10;
const MAX_COLORS = 20;

export interface PaletteReport { colors: string[]; count: number; }

export function extractPalette($: CheerioAPI): PaletteReport {
  const refs = new Set<string>();

  const collect = (text: string) => {
    const hex = text.matchAll(/#([0-9a-f]{3}|[0-9a-f]{6})\b/gi);
    for (const m of hex) refs.add('#' + m[1].toLowerCase());
    const rgb = text.matchAll(/rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+/gi);
    for (const m of rgb) refs.add(m[0].toLowerCase() + ')');
  };

  $('[style]').each((_, el) => collect($(el).attr('style') ?? ''));
  $('style').each((_, el) => collect($(el).html() ?? ''));

  type Lab = NonNullable<ReturnType<typeof toLab>>;
  const labs: { src: string; lab: Lab }[] = [];
  for (const ref of refs) {
    const parsed = parseCuloriColor(ref);
    if (!parsed) continue;
    const lab = toLab(parsed);
    if (!lab) continue;
    labs.push({ src: ref, lab });
  }

  const clusters: { rep: string; lab: Lab }[] = [];
  for (const { src, lab } of labs) {
    const match = clusters.find((c) => dE(c.lab, lab) < CLUSTER_THRESHOLD);
    if (!match) clusters.push({ rep: src, lab });
  }

  return {
    colors: clusters.slice(0, MAX_COLORS).map((c) => c.rep),
    count: clusters.length,
  };
}
