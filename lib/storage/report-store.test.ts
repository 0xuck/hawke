import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReportT } from '@/lib/schemas/report';

const SCORED_ITEM = { score: 50, reasoning: 'ok', recommendations: [] };

// NOTE: hand-rolled fixture — keep field shape in sync with `Report` in lib/schemas/report.ts.
//       TypeScript will flag missing fields; add new defaults here when the schema grows.
const FIXTURE: ReportT = {
  jobId: 'fixture',
  url: 'https://example.com/',
  screenshotUrl: '/api/job-image?job=fixture',
  screenshotWidth: 1280,
  screenshotHeight: 720,
  metadata: { title: 'Example', description: null },
  calibration: {
    site_type: 'product',
    target_audience: 'developers',
    conversion_goal: 'sign-up',
    expected_patterns: [],
    expected_sections: [],
    confidence_score: 0.8,
  },
  technical_metrics: {
    heading_hierarchy: { has_h1: true, h1_count: 1, outline: [], is_logical: true },
    color_contrast: { samples: [], avg_ratio: 4.5, fail_count: 0 },
    fonts: { families: [], sizes: [] },
    palette: { colors: [], count: 0 },
    buttons: { variants: 1, styles: [] },
  },
  overall: { general_score: 50, content_score: 50, uiux_score: 50, summary: '', ux_summary: '', ui_summary: '', top_findings: [] },
  dimensions: {
    funnel_logic: SCORED_ITEM,
    message_hierarchy: SCORED_ITEM,
    content_completeness: SCORED_ITEM,
    visual_hierarchy: SCORED_ITEM,
    cta_clarity: SCORED_ITEM,
    whitespace: SCORED_ITEM,
    visual_consistency: SCORED_ITEM,
    navigation: SCORED_ITEM,
  },
  sections: [],
  ai_visibility: null,
  incompleteCapture: false,
  disclaimer: 'test',
};

let tmp: string;
beforeEach(async () => {
  tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'hawke-report-store-'));
  vi.spyOn(process, 'cwd').mockReturnValue(tmp);
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(tmp, { recursive: true, force: true });
});

// vi.isolateModulesAsync is not available in vitest 4.1.8; we reset the module
// cache inside each test so the fresh import picks up the cwd spy set in beforeEach.
describe('saveReport / loadReport (filesystem)', () => {
  it('writes a report under data/reports/<host>/<stamp>/report.json and reads it back', async () => {
    vi.resetModules();
    const { saveReport, loadReport } = await import('./report-store');
    const saved = await saveReport(FIXTURE);
    expect(saved).not.toBeNull();
    expect(saved!.permalink).toMatch(/^\/report\/example\.com\/\d{8}-\d{6}$/);
    const stamp = saved!.permalink.split('/').at(-1)!;
    const onDisk = path.join(tmp, 'data', 'reports', 'example.com', stamp, 'report.json');
    expect((await fs.stat(onDisk)).isFile()).toBe(true);

    const loaded = await loadReport('example.com', stamp);
    expect(loaded?.url).toBe(FIXTURE.url);
    expect(loaded?.overall.general_score).toBe(50);
  });

  it('returns null when the report file is missing', async () => {
    vi.resetModules();
    const { loadReport } = await import('./report-store');
    expect(await loadReport('nope.example', '20260101-000000')).toBeNull();
  });

  it('returns null when the JSON on disk does not match the Report schema', async () => {
    vi.resetModules();
    const { loadReport } = await import('./report-store');
    const dir = path.join(tmp, 'data', 'reports', 'bad.example', '20260101-000000');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'report.json'), '{"not":"a report"}');
    expect(await loadReport('bad.example', '20260101-000000')).toBeNull();
  });

  it('writes atomically — no partial file is visible', async () => {
    vi.resetModules();
    const { saveReport } = await import('./report-store');
    const saved = await saveReport(FIXTURE);
    const stamp = saved!.permalink.split('/').at(-1)!;
    const dir = path.join(tmp, 'data', 'reports', 'example.com', stamp);
    const entries = await fs.readdir(dir);
    // Only report.json — no leftover *.tmp from the write-then-rename path.
    expect(entries.sort()).toEqual(['report.json']);
  });
});
