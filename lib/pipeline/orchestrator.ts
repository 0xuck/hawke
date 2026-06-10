import { JobStore } from '@/lib/storage/job-store';
import { saveReport } from '@/lib/storage/report-store';
import { incrementAnalyses } from '@/lib/admin/stats';
import { type ScrapedPage } from './scrape';
import { parsePage } from './parse';
import { runIdentity, runContent, runUIUX, runSections, runSliceVision, runAIVisibility } from './analyze';
import { scrapePlaywright } from './scrape-playwright';
import { buildReport, buildReportFromSections, buildReportFromSlices } from './report';
import { buildSections } from './sections';
import { validateAndNormalizeUrl } from './url';
import { ErrorCode, PipelineError, USER_MESSAGES, type StepName } from '@/lib/errors';
import type { SseEvent } from '@/lib/sse';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';

// Below the analyze function's 300s ceiling, with margin for the final report persist.
// The serverless Chromium path (cold-start + scroll-through) needs more room than local.
const PIPELINE_TIMEOUT_MS = 270_000;

function logStep(jobId: string, step: string, status: string, extra: Record<string, unknown> = {}) {
  const parts = [`[${new Date().toTimeString().slice(0, 8)}]`, `job=${jobId}`, `step=${step}`, `status=${status}`];
  for (const [k, v] of Object.entries(extra)) parts.push(`${k}=${v}`);
  console.log(parts.join(' '));
}

export async function* runPipeline(
  rawUrl: string,
): AsyncGenerator<SseEvent> {
  const scrapeFn = scrapePlaywright;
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
    scraped = await scrapeFn(url, aborter.signal);
    const parsed = parsePage(scraped.rawHtml);
    strippedHtml = parsed.strippedHtml;
    metrics = parsed.metrics;
    await store.writeScrape(scraped, strippedHtml, { fullResDisplay: true });
    const displayScreenshotUrl = `/api/job-image?job=${store.jobId}`;
    yield {
      event: 'step',
      data: {
        step: 'scrape',
        status: 'done',
        durationMs: Date.now() - t,
        preview: { screenshotUrl: displayScreenshotUrl, metadataTitle: scraped.metadata.title },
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

    // 4. Sections — DOM-first: boundaries from the DOM (deterministic), Claude
    //    names + scores each section. Falls back to the legacy content+uiux flow on
    //    DOM-poor pages (< 2 usable sections).
    yield { event: 'step', data: { step: 'content', status: 'started' } };
    yield { event: 'step', data: { step: 'uiux', status: 'started' } };
    logStep(store.jobId, 'sections', 'started');
    const secStart = Date.now();
    const meta = { title: scraped.metadata.title, description: scraped.metadata.description };

    // AI Visibility (Prompt 4) runs in parallel with the main analysis — additive and
    // non-fatal: a failure leaves ai_visibility null without breaking the core report.
    const aiVisibilityP = runAIVisibility(scraped, calibration, strippedHtml, store, aborter.signal)
      .catch((e) => { console.error(`[${store.jobId}] AI visibility failed:`, e); return null; });

    let report;
    // Slice-vision: Claude segments the page itself from ordered full-res tiles.
    logStep(store.jobId, 'sections', 'slice-vision');
    const sliceResult = await runSliceVision(scraped, calibration, store, aborter.signal);
    if (sliceResult) {
      const { analysis, truncated } = sliceResult;
      report = buildReportFromSlices({
        jobId: store.jobId,
        url,
        screenshotUrl: displayScreenshotUrl,
        screenshotWidth: scraped.screenshotWidth,
        screenshotHeight: scraped.screenshotHeight,
        metadata: meta,
        calibration,
        technical_metrics: metrics,
        analysis,
        incompleteCapture: scraped.incompleteCapture || truncated,
      });
      logStep(store.jobId, 'sections', 'slice-done', { durationMs: Date.now() - secStart, sections: analysis.sections.length, truncated });
    } else if (buildSections(scraped.domBlocks).length >= 2) {
      const { sections: domSections, analysis } = await runSections(scraped, calibration, store, aborter.signal);
      report = buildReportFromSections({
        jobId: store.jobId,
        url,
        screenshotUrl: displayScreenshotUrl,
        screenshotWidth: scraped.screenshotWidth,
        screenshotHeight: scraped.screenshotHeight,
        metadata: meta,
        calibration,
        technical_metrics: metrics,
        domSections,
        analysis,
        incompleteCapture: scraped.incompleteCapture,
      });
      logStep(store.jobId, 'sections', 'done', { durationMs: Date.now() - secStart, sections: domSections.length });
    } else {
      // lowStructure fallback (e.g. akbank: no usable DOM section structure)
      logStep(store.jobId, 'sections', 'lowStructure');
      const results = await Promise.allSettled([
        runContent(scraped, metrics, calibration, strippedHtml, store, aborter.signal),
        runUIUX(scraped, calibration, store, aborter.signal),
      ]);
      if (results[0].status === 'rejected') throw results[0].reason;
      if (results[1].status === 'rejected') throw results[1].reason;
      report = buildReport({
        jobId: store.jobId,
        url,
        screenshotUrl: displayScreenshotUrl,
        screenshotWidth: scraped.screenshotWidth,
        screenshotHeight: scraped.screenshotHeight,
        metadata: meta,
        calibration,
        technical_metrics: metrics,
        content: results[0].value,
        uiux: results[1].value,
        incompleteCapture: scraped.incompleteCapture,
      });
      logStep(store.jobId, 'sections', 'fallback-done', { durationMs: Date.now() - secStart });
    }

    report.ai_visibility = await aiVisibilityP;
    logStep(store.jobId, 'ai-visibility', report.ai_visibility ? 'done' : 'skipped', report.ai_visibility ? { score: report.ai_visibility.ai_visibility_score } : {});

    yield { event: 'step', data: { step: 'content', status: 'done', durationMs: Date.now() - secStart } };
    yield { event: 'step', data: { step: 'uiux', status: 'done', durationMs: Date.now() - secStart } };

    // 5. Persist report, then clean up heavy artifacts (crops, raw HTML, prompts).
    await store.writeReport(report);
    await store.finalize('success');
    const saved = await saveReport(report).catch((e) => {
      console.error(`[${store.jobId}] report persist failed:`, e);
      return null;
    });
    // Remove heavy artifacts after persist. Screenshot stays for /api/job-image.
    await store.cleanup();
    void incrementAnalyses();
    yield { event: 'complete', data: { report, permalink: saved?.permalink ?? null } };
    logStep(store.jobId, 'pipeline', 'complete', { generalScore: report.overall.general_score, permalink: saved?.permalink ?? 'none' });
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
