import * as cheerio from 'cheerio';
import { strip } from './strip';
import { extractHeadings } from './metrics/headings';
import { extractContrast } from './metrics/contrast';
import { extractFonts } from './metrics/fonts';
import { extractPalette } from './metrics/palette';
import { extractButtons } from './metrics/buttons';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';

export function parsePage(rawHtml: string): { strippedHtml: string; metrics: TechnicalMetrics } {
  const strippedHtml = strip(rawHtml);
  const $ = cheerio.load(strippedHtml);
  const metrics: TechnicalMetrics = {
    heading_hierarchy: extractHeadings($),
    color_contrast: extractContrast($),
    fonts: extractFonts($),
    palette: extractPalette($),
    buttons: extractButtons($),
  };
  return { strippedHtml, metrics };
}
