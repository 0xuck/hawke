import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import type { z } from 'zod';
import {
  Calibration, type CalibrationT,
  ContentAnalysis, type ContentAnalysisT,
  UIUXAnalysis, type UIUXAnalysisT,
} from '@/lib/schemas/report';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';
import type { ScrapedPage } from './scrape';
import { ErrorCode, PipelineError, USER_MESSAGES, type StepName } from '@/lib/errors';
import { IDENTITY_SYSTEM, buildIdentityUserText, excerptHtml } from '@/lib/prompts/identity';
import { CONTENT_SYSTEM, buildContentUserText } from '@/lib/prompts/content';
import { UIUX_SYSTEM, buildUIUXUserText } from '@/lib/prompts/uiux';
import { applyMethods, resolveLiveRegion } from './segment';
import { cropSection } from './crop-image';
import { JobStore } from '@/lib/storage/job-store';

const MODEL = anthropic('claude-opus-4-8');

export async function runIdentity(
  scraped: ScrapedPage,
  metrics: TechnicalMetrics,
  strippedHtml: string,
  store: JobStore,
  signal?: AbortSignal,
): Promise<CalibrationT> {
  const userText = buildIdentityUserText({
    url: scraped.metadata.sourceUrl,
    title: scraped.metadata.title,
    description: scraped.metadata.description,
    ogDescription: scraped.metadata.ogDescription,
    metrics,
    strippedHtmlExcerpt: excerptHtml(strippedHtml),
  });
  const response = await callClaude({
    system: IDENTITY_SYSTEM,
    userText,
    screenshot: scraped.screenshot,
    schema: Calibration,
    step: 'identity',
    signal,
  });
  await store.writePrompt(
    'identity',
    { system: IDENTITY_SYSTEM, user: userText, screenshotPath: store.screenshotPath() },
    response,
  );
  return response;
}

export async function runContent(
  scraped: ScrapedPage,
  metrics: TechnicalMetrics,
  calibration: CalibrationT,
  strippedHtml: string,
  store: JobStore,
  signal?: AbortSignal,
): Promise<ContentAnalysisT> {
  const userText = buildContentUserText({ calibration, metrics, strippedHtml });
  const response = await callClaude({
    system: CONTENT_SYSTEM,
    userText,
    screenshot: scraped.screenshot,
    schema: ContentAnalysis,
    step: 'content',
    signal,
  });
  await store.writePrompt(
    'content',
    { system: CONTENT_SYSTEM, user: userText, screenshotPath: store.screenshotPath() },
    response,
  );
  return response;
}

export async function runUIUX(
  scraped: ScrapedPage,
  calibration: CalibrationT,
  store: JobStore,
  signal?: AbortSignal,
): Promise<UIUXAnalysisT> {
  const userText = buildUIUXUserText(calibration, scraped.domBlocks, scraped.screenshotHeight);
  const response = await callClaude({
    system: UIUX_SYSTEM,
    userText,
    screenshot: scraped.screenshot,
    schema: UIUXAnalysis,
    step: 'uiux',
    signal,
  });

  // EXPERIMENTAL (section-boundary harness): compute all 3 methods' regions, persist a
  // comparison sidecar, and set the LIVE region via the fallback ladder (geometry → vision).
  const methods = applyMethods(response.sections, scraped.domBlocks, scraped.screenshotHeight);
  await store.writeExperiment({
    formatScreenshotUrl: scraped.screenshotUrl,
    formatW: scraped.screenshotWidth,
    formatH: scraped.screenshotHeight,
    sections: methods,
  });

  // Real server-side crops per method (geometry / vision / pixel) from the screenshot buffer.
  const cropPickers: { key: string; pick: (m: (typeof methods)[number]) => typeof m.regionGeometry }[] = [
    { key: 'geometry', pick: (m) => m.regionGeometry },
    { key: 'vision', pick: (m) => m.regionVision },
    { key: 'pixel', pick: (m) => m.regionPixel },
  ];
  for (let i = 0; i < methods.length; i++) {
    for (const cp of cropPickers) {
      const region = cp.pick(methods[i]);
      if (!region) continue;
      try {
        await store.writeCrop(cp.key, i, await cropSection(scraped.screenshot, region));
      } catch {
        // a single bad crop must not fail the analysis
      }
    }
  }

  response.sections = response.sections.map((s, i) => ({ ...s, region: resolveLiveRegion(methods[i]) }));

  await store.writePrompt(
    'uiux',
    { system: UIUX_SYSTEM, user: userText, screenshotPath: store.screenshotPath() },
    response,
  );
  return response;
}

interface ClaudeCallArgs<T> {
  system: string;
  userText: string;
  screenshot: Buffer;
  schema: z.ZodType<T>;
  step: StepName;
  signal?: AbortSignal;
}

export async function callClaude<T>(args: ClaudeCallArgs<T>): Promise<T> {
  try {
    const { object } = await generateObject({
      model: MODEL,
      schema: args.schema,
      system: args.system,
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: args.userText },
            { type: 'image', image: args.screenshot },
          ],
        },
      ],
      maxRetries: 2,
      abortSignal: args.signal,
    });
    return object;
  } catch (e) {
    const code = mapClaudeError(e);
    throw new PipelineError(code, USER_MESSAGES[code], args.step, isRetryable(code), e);
  }
}

function mapClaudeError(e: unknown): ErrorCode {
  const err = e as { name?: string; statusCode?: number; status?: number };
  if (err?.name === 'AbortError' || String(e).includes('aborted')) return ErrorCode.PIPELINE_TIMEOUT;
  const status = err?.statusCode ?? err?.status;
  if (status === 429) return ErrorCode.CLAUDE_RATE_LIMIT;
  if (typeof status === 'number' && status >= 500) return ErrorCode.CLAUDE_API_ERROR;
  if (err?.name === 'AI_NoObjectGeneratedError') return ErrorCode.CLAUDE_SCHEMA_INVALID;
  return ErrorCode.CLAUDE_API_ERROR;
}

function isRetryable(code: ErrorCode): boolean {
  return code === ErrorCode.CLAUDE_RATE_LIMIT
    || code === ErrorCode.CLAUDE_API_ERROR
    || code === ErrorCode.CLAUDE_SCHEMA_INVALID
    || code === ErrorCode.PIPELINE_TIMEOUT;
}
