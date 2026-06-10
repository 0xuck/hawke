import { promises as fs } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReportT } from '@/lib/schemas/report';

// We import lazily inside each test so the cwd override below is in effect when
// the module reads its DATA_ROOT constant.
async function load() {
  return await import('./report-store');
}

const SCORED_ITEM = { score: 50, reasoning: 'ok', recommendations: [] };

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
  overall: { general_score: 50, content_score: 50, uiux_score: 50, summary: '', top_findings: [] },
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
  vi.resetModules(); // force the module to re-read process.cwd()
});
afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('saveReport / loadReport (filesystem)', () => {
  it('writes a report under data/reports/<host>/<stamp>/report.json and reads it back', async () => {
    const { saveReport, loadReport } = await load();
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
    const { loadReport } = await load();
    expect(await loadReport('nope.example', '20260101-000000')).toBeNull();
  });

  it('returns null when the JSON on disk does not match the Report schema', async () => {
    const { loadReport } = await load();
    const dir = path.join(tmp, 'data', 'reports', 'bad.example', '20260101-000000');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'report.json'), '{"not":"a report"}');
    expect(await loadReport('bad.example', '20260101-000000')).toBeNull();
  });

  it('writes atomically — no partial file is visible', async () => {
    const { saveReport } = await load();
    const saved = await saveReport(FIXTURE);
    const stamp = saved!.permalink.split('/').at(-1)!;
    const dir = path.join(tmp, 'data', 'reports', 'example.com', stamp);
    const entries = await fs.readdir(dir);
    // Only report.json — no leftover *.tmp from the write-then-rename path.
    expect(entries.sort()).toEqual(['report.json']);
  });
});
