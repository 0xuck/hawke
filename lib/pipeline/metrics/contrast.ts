import type { CheerioAPI } from 'cheerio';

export interface ContrastSample { fg: string; bg: string; ratio: number; passes_aa: boolean; }
export interface ContrastReport { samples: ContrastSample[]; avg_ratio: number; fail_count: number; }

const MAX_SAMPLES = 30;

export function extractContrast($: CheerioAPI): ContrastReport {
  const samples: ContrastSample[] = [];
  $('[style]').each((_, el) => {
    if (samples.length >= MAX_SAMPLES) return false;
    const style = $(el).attr('style') ?? '';
    const fg = parseColorDecl(style, /(?:^|;)\s*color\s*:\s*([^;]+)/i);
    const bg = parseColorDecl(style, /(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/i);
    if (!fg || !bg) return;
    const ratio = contrastRatio(fg, bg);
    if (!Number.isFinite(ratio)) return;
    samples.push({ fg: fg.hex, bg: bg.hex, ratio: round(ratio, 2), passes_aa: ratio >= 4.5 });
  });
  const avg_ratio = samples.length ? round(samples.reduce((s, x) => s + x.ratio, 0) / samples.length, 2) : 0;
  const fail_count = samples.filter((s) => !s.passes_aa).length;
  return { samples, avg_ratio, fail_count };
}

function parseColorDecl(style: string, re: RegExp): { hex: string; rgb: [number, number, number] } | null {
  const match = re.exec(style);
  if (!match) return null;
  return parseColor(match[1].trim());
}

function parseColor(input: string): { hex: string; rgb: [number, number, number] } | null {
  const hexMatch = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (hexMatch) {
    let hex = hexMatch[1];
    if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    return { hex: `#${hex.toLowerCase()}`, rgb: [r, g, b] };
  }
  const rgbMatch = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(input);
  if (rgbMatch) {
    const r = +rgbMatch[1], g = +rgbMatch[2], b = +rgbMatch[3];
    return { hex: rgbToHex(r, g, b), rgb: [r, g, b] };
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number) {
  return '#' + [r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('');
}

function relLuminance([r, g, b]: [number, number, number]): number {
  const norm = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * norm[0] + 0.7152 * norm[1] + 0.0722 * norm[2];
}

function contrastRatio(fg: { rgb: [number, number, number] }, bg: { rgb: [number, number, number] }): number {
  const l1 = relLuminance(fg.rgb);
  const l2 = relLuminance(bg.rgb);
  const [lighter, darker] = l1 > l2 ? [l1, l2] : [l2, l1];
  return (lighter + 0.05) / (darker + 0.05);
}

function round(n: number, places: number) {
  const p = 10 ** places;
  return Math.round(n * p) / p;
}
