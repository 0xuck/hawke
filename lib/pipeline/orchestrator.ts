import { JobStore } from '@/lib/storage/job-store';
import { scrape, type ScrapedPage } from './scrape';
import { parsePage } from './parse';
import { runIdentity, runContent, runUIUX } from './analyze';
import { buildReport } from './report';
import { validateAndNormalizeUrl } from './url';
import { ErrorCode, PipelineError, USER_MESSAGES, type StepName } from '@/lib/errors';
import type { SseEvent } from '@/lib/sse';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';

const PIPELINE_TIMEOUT_MS = 170_000;

function logStep(jobId: string, step: string, status: string, extra: Record<string, unknown> = {}) {
  const parts = [`[${new Date().toTimeString().slice(0, 8)}]`, `job=${jobId}`, `step=${step}`, `status=${status}`];
  for (const [k, v] of Object.entries(extra)) parts.push(`${k}=${v}`);
  console.log(parts.join(' '));
}

export async function* runPipeline(rawUrl: string): AsyncGenerator<SseEvent> {
  let url: string;
  try {
    url = validateAndNormalizeUrl(rawUrl);
  } catch (e) {
    const err = e as PipelineError;
    yield { event: 'error', data: { step: undefined, code: err.code, message: err.userMessage, retryable: false } };
    return;
  }

  const store = await JobStore.init(url);
  yield { event: 'job_started', data: { jobId: store.jobId, url } };

  const aborter = new AbortController();
  const timeoutId = setTimeout(() => aborter.abort(), PIPELINE_TIMEOUT_MS);

  let scraped: ScrapedPage | undefined;
  let strippedHtml = '';
  let metrics: TechnicalMetrics;

  try {
    // 1. Scrape
    yield { event: 'step', data: { step: 'scrape' satisfies StepName, status: 'started' } };
    logStep(store.jobId, 'scrape', 'started');
    let t = Date.now();
    scraped = await scrape(url, aborter.signal);
    const parsed = parsePage(scraped.rawHtml);
    strippedHtml = parsed.strippedHtml;
    metrics = parsed.metrics;
    await store.writeScrape(scraped, strippedHtml);
    yield {
      event: 'step',
      data: {
        step: 'scrape',
        status: 'done',
        durationMs: Date.now() - t,
        preview: { screenshotUrl: scraped.screenshotUrl, metadataTitle: scraped.metadata.title },
      },
    };
    logStep(store.jobId, 'scrape', 'done', { durationMs: Date.now() - t, htmlSize: scraped.rawHtml.length });

    // 2. Parse (synchronous post-scrape; emit step events anyway for UI)
    yield { event: 'step', data: { step: 'parse', status: 'started' } };
    logStep(store.jobId, 'parse', 'started');
    t = Date.now();
    await store.writeMetrics(metrics);
    yield { event: 'step', data: { step: 'parse', status: 'done', durationMs: Date.now() - t } };
    logStep(store.jobId, 'parse', 'done', { durationMs: Date.now() - t });

    // 3. Identity (Prompt 1)
    yield { event: 'step', data: { step: 'identity', status: 'started' } };
    logStep(store.jobId, 'identity', 'started');
    t = Date.now();
    const calibration = await runIdentity(scraped, metrics, strippedHtml, store, aborter.signal);
    yield { event: 'step', data: { step: 'identity', status: 'done', durationMs: Date.now() - t, result: calibration } };
    logStep(store.jobId, 'identity', 'done', { durationMs: Date.now() - t, siteType: calibration.site_type });

    // 4. Content + UI/UX in parallel
    yield { event: 'step', data: { step: 'content', status: 'started' } };
    yield { event: 'step', data: { step: 'uiux', status: 'started' } };
    logStep(store.jobId, 'content', 'started');
    logStep(store.jobId, 'uiux', 'started');
    const contentStart = Date.now();
    const uiuxStart = Date.now();
    const results = await Promise.allSettled([
      runContent(scraped, metrics, calibration, strippedHtml, store, aborter.signal),
      runUIUX(scraped, calibration, store, aborter.signal),
    ]);
    if (results[0].status === 'rejected') throw results[0].reason;
    if (results[1].status === 'rejected') throw results[1].reason;
    const content = results[0].value;
    const uiux = results[1].value;
    yield { event: 'step', data: { step: 'content', status: 'done', durationMs: Date.now() - contentStart, result: content } };
    yield { event: 'step', data: { step: 'uiux', status: 'done', durationMs: Date.now() - uiuxStart, result: uiux } };
    logStep(store.jobId, 'content', 'done', { durationMs: Date.now() - contentStart, score: content.overall_content_score });
    logStep(store.jobId, 'uiux', 'done', { durationMs: Date.now() - uiuxStart, score: uiux.overall_uiux_score });

    // 5. Build report
    const report = buildReport({
      jobId: store.jobId,
      url,
      screenshotUrl: scraped.screenshotUrl,
      screenshotWidth: scraped.screenshotWidth,
      screenshotHeight: scraped.screenshotHeight,
      metadata: { title: scraped.metadata.title, description: scraped.metadata.description },
      calibration,
      technical_metrics: metrics,
      content,
      uiux,
    });
    await store.writeReport(report);
    await store.finalize('success');
    yield { event: 'complete', data: { report } };
    logStep(store.jobId, 'pipeline', 'complete', { generalScore: report.overall.general_score });
  } catch (e) {
    const err = e instanceof PipelineError ? e
      : new PipelineError(ErrorCode.UNKNOWN, USER_MESSAGES[ErrorCode.UNKNOWN], undefined, false, e);
    console.error(`[${store.jobId}] Pipeline failed:`, err.code, err.cause);
    logStep(store.jobId, err.step ?? 'pipeline', 'error', { code: err.code });
    await store.finalize('error', err);
    yield { event: 'error', data: { step: err.step, code: err.code, message: err.userMessage, retryable: err.retryable } };
  } finally {
    clearTimeout(timeoutId);
  }
}
