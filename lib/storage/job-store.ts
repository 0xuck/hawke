import { promises as fs } from 'node:fs';
import path from 'node:path';
import { PipelineError, type StepName } from '@/lib/errors';

type FinalStatus = 'success' | 'error';

interface MetaJson {
  url: string;
  jobId: string;
  startedAt: string;
  finishedAt?: string;
  status: 'running' | FinalStatus;
  error?: { code: string; step?: StepName; message: string; cause?: string };
}

const ROOT = path.join(process.cwd(), 'data', 'jobs');

// Write debug artifacts (raw HTML, prompts, crops) to disk. Always on — we self-host on a
// real filesystem. Heavy artifacts are cleaned up by `cleanup()` after a successful analysis.
// Set HAWKE_DEBUG_ARTIFACTS=0 to disable (e.g. for read-only filesystems).
const PERSIST_ARTIFACTS = process.env.HAWKE_DEBUG_ARTIFACTS !== '0';

export class JobStore {
  private constructor(
    public readonly jobId: string,
    public readonly rootDir: string,
    public readonly url: string,
  ) {}

  static async init(url: string): Promise<JobStore> {
    const slug = slugifyUrl(url);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const jobId = `${stamp}_${slug}`;
    const rootDir = path.join(ROOT, jobId);
    if (!PERSIST_ARTIFACTS) return new JobStore(jobId, rootDir, url);

    await fs.mkdir(rootDir, { recursive: true });
    await fs.mkdir(path.join(rootDir, '01-scrape'), { recursive: true });
    await fs.mkdir(path.join(rootDir, '02-parse'), { recursive: true });
    await fs.mkdir(path.join(rootDir, '03-prompts', '1-identity'), { recursive: true });
    await fs.mkdir(path.join(rootDir, '03-prompts', '2-content'), { recursive: true });
    await fs.mkdir(path.join(rootDir, '03-prompts', '3-uiux'), { recursive: true });

    const meta: MetaJson = {
      url,
      jobId,
      startedAt: new Date().toISOString(),
      status: 'running',
    };
    await fs.writeFile(path.join(rootDir, 'meta.json'), JSON.stringify(meta, null, 2));
    return new JobStore(jobId, rootDir, url);
  }

  static reattach(jobId: string, url: string): JobStore {
    const rootDir = path.join(ROOT, jobId);
    return new JobStore(jobId, rootDir, url);
  }

  async writeScrape(
    scraped: {
      screenshot: Buffer;
      // Full-resolution capture (pre-vision-downscale), used as the display image
      // when `fullResDisplay` is set so manual inspection isn't a squished thumbnail.
      screenshotFull?: Buffer;
      rawHtml: string;
      metadata: unknown;
      // EXPERIMENTAL (section-boundary harness)
      domBlocks?: unknown;
    },
    strippedHtml: string,
    opts?: { fullResDisplay?: boolean },
  ): Promise<void> {
    if (!PERSIST_ARTIFACTS) return;
    const dir = path.join(this.rootDir, '01-scrape');
    const display = opts?.fullResDisplay && scraped.screenshotFull ? scraped.screenshotFull : scraped.screenshot;
    await fs.writeFile(path.join(dir, 'screenshot.png'), display);
    await fs.writeFile(path.join(dir, 'raw.html'), scraped.rawHtml);
    if (strippedHtml) await fs.writeFile(path.join(dir, 'stripped.html'), strippedHtml);
    await fs.writeFile(path.join(dir, 'metadata.json'), JSON.stringify(scraped.metadata, null, 2));
    if (scraped.domBlocks !== undefined) {
      await fs.writeFile(path.join(dir, 'dom-blocks.json'), JSON.stringify(scraped.domBlocks, null, 2));
    }
  }

  async writeMetrics(metrics: unknown): Promise<void> {
    if (!PERSIST_ARTIFACTS) return;
    await fs.writeFile(
      path.join(this.rootDir, '02-parse', 'metrics.json'),
      JSON.stringify(metrics, null, 2),
    );
  }

  async writePrompt(
    name: 'identity' | 'content' | 'uiux' | 'ai-visibility',
    request: { system: string; user: string; screenshotPath: string },
    response: unknown,
  ): Promise<void> {
    if (!PERSIST_ARTIFACTS) return;
    const slot = { identity: '1-identity', content: '2-content', uiux: '3-uiux', 'ai-visibility': '4-ai-visibility' }[name];
    const dir = path.join(this.rootDir, '03-prompts', slot);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'request.json'), JSON.stringify(request, null, 2));
    await fs.writeFile(path.join(dir, 'response.json'), JSON.stringify(response, null, 2));
  }

  async writeReport(report: unknown): Promise<void> {
    if (!PERSIST_ARTIFACTS) return;
    await fs.writeFile(path.join(this.rootDir, 'report.json'), JSON.stringify(report, null, 2));
  }

  // EXPERIMENTAL (section-boundary harness): per-job comparison data for the methods.
  async writeExperiment(data: unknown): Promise<void> {
    if (!PERSIST_ARTIFACTS) return;
    await fs.writeFile(path.join(this.rootDir, 'sections-experiment.json'), JSON.stringify(data, null, 2));
  }

  // EXPERIMENTAL (section-boundary harness): a real cropped section image per method.
  // `ext` lets the slice path persist JPEG tiles with a truthful extension.
  async writeCrop(method: string, index: number, buf: Buffer, ext: 'png' | 'jpg' = 'png'): Promise<void> {
    if (!PERSIST_ARTIFACTS) return;
    const dir = path.join(this.rootDir, 'crops');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, `${method}-${index}.${ext}`), buf);
  }

  async finalize(status: FinalStatus, error?: PipelineError): Promise<void> {
    if (!PERSIST_ARTIFACTS) return;
    const metaPath = path.join(this.rootDir, 'meta.json');
    const meta: MetaJson = JSON.parse(await fs.readFile(metaPath, 'utf-8'));
    meta.status = status;
    meta.finishedAt = new Date().toISOString();
    if (error) {
      meta.error = {
        code: error.code,
        step: error.step,
        message: error.userMessage,
        cause: error.cause ? String(error.cause) : undefined,
      };
    }
    await fs.writeFile(metaPath, JSON.stringify(meta, null, 2));
  }

  screenshotPath(): string {
    return path.join(this.rootDir, '01-scrape', 'screenshot.png');
  }

  /**
   * Removes heavy artifacts (crops, prompt logs, raw HTML, metrics) after a successful
   * analysis to prevent disk bloat. Keeps report.json, meta.json, and the screenshot
   * (still served by /api/job-image).
   */
  async cleanup(): Promise<void> {
    try {
      // Keep screenshot.png in 01-scrape, remove everything else in that dir.
      const scrapeDir = path.join(this.rootDir, '01-scrape');
      for (const f of ['raw.html', 'stripped.html', 'metadata.json', 'dom-blocks.json']) {
        await fs.rm(path.join(scrapeDir, f), { force: true });
      }
      const dirs = ['02-parse', '03-prompts', 'crops'];
      for (const dir of dirs) {
        await fs.rm(path.join(this.rootDir, dir), { recursive: true, force: true });
      }
      await fs.rm(path.join(this.rootDir, 'sections-experiment.json'), { force: true });
    } catch {
      // Non-fatal — cleanup is best-effort.
    }
  }
}

function slugifyUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
  } catch {
    return url.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40);
  }
}
