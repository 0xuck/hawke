import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import type { z } from 'zod';
import {
  Calibration, type CalibrationT,
  ContentAnalysis, type ContentAnalysisT,
  UIUXAnalysis, type UIUXAnalysisT,
  SectionsAnalysis, type SectionsAnalysisT,
  SliceAnalysis, type SliceAnalysisT,
  AiVisibility, type AiVisibilityT,
} from '@/lib/schemas/report';
import { buildSections, type DomSection } from './sections';
import { sliceImage } from './slice-image';
import { packTilesIntoBatches, mergeSliceAnalyses } from './slice-merge';
import { detectStructuredData } from './structured-data';
import { SECTIONS_SYSTEM, buildSectionsUserText } from '@/lib/prompts/sections';
import { SLICE_SYSTEM, buildSliceUserText } from '@/lib/prompts/slice-vision';
import { AI_VISIBILITY_SYSTEM, buildAiVisibilityUserText } from '@/lib/prompts/ai-visibility';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';
import type { ScrapedPage } from './scrape';
import { ErrorCode, PipelineError, USER_MESSAGES, type StepName } from '@/lib/errors';
import { IDENTITY_SYSTEM, buildIdentityUserText, excerptHtml } from '@/lib/prompts/identity';
import { CONTENT_SYSTEM, buildContentUserText } from '@/lib/prompts/content';
import { UIUX_SYSTEM, buildUIUXUserText } from '@/lib/prompts/uiux';
import { applyMethods, resolveLiveRegion } from './segment';
import { cropSection } from './crop-image';
import { JobStore } from '@/lib/storage/job-store';

// Default to the economical Haiku tier. Override without code changes by setting
// CLAUDE_MODEL in .env.local (e.g. CLAUDE_MODEL=claude-opus-4-8 for the top model).
const MODEL = anthropic(process.env.CLAUDE_MODEL ?? 'claude-haiku-4-5');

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

/**
 * DOM-first section analysis: split the page into sections from the DOM
 * (deterministic), crop one image per section, and have Claude name + score each
 * by index. Boundaries come from the DOM, never from Claude.
 */
export async function runSections(
  scraped: ScrapedPage,
  calibration: CalibrationT,
  store: JobStore,
  signal?: AbortSignal,
): Promise<{ sections: DomSection[]; analysis: SectionsAnalysisT }> {
  const sections = buildSections(scraped.domBlocks);
  const images: { label: string; buf: Buffer }[] = [];
  for (const s of sections) {
    try {
      const buf = await cropSection(scraped.screenshot, { top: s.top, bottom: s.bottom });
      await store.writeCrop('section', s.index, buf);
      images.push({ label: `Section ${s.index}`, buf });
    } catch {
      // skip a single bad crop
    }
  }
  const userText = buildSectionsUserText(calibration, sections);
  const analysis = await callClaudeImages({
    system: SECTIONS_SYSTEM,
    userText,
    images,
    schema: SectionsAnalysis,
    step: 'uiux',
    signal,
  });
  await store.writePrompt(
    'uiux',
    { system: SECTIONS_SYSTEM, user: userText, screenshotPath: store.screenshotPath() },
    analysis,
  );
  return { sections, analysis };
}

/**
 * Slice-vision: slice the full-resolution screenshot into ordered top-to-bottom
 * tiles and let Claude segment the page itself from the visual flow. No DOM
 * boundaries — Claude returns its own sections.
 */
export async function runSliceVision(
  scraped: ScrapedPage,
  calibration: CalibrationT,
  store: JobStore,
  signal?: AbortSignal,
): Promise<{ analysis: SliceAnalysisT; truncated: boolean }> {
  const fullBuf = scraped.screenshotFull ?? scraped.screenshot;
  const tiles = await sliceImage(fullBuf);
  for (let i = 0; i < tiles.length; i++) {
    await store.writeCrop('tile', i, tiles[i], 'jpg');
  }

  // A short page is one batch (one Claude call) — unchanged. An extremely tall page whose
  // tiles would overflow Anthropic's per-request payload limit is split into contiguous
  // batches, each its own call, merged afterward. Past the batch cap the tail is dropped.
  const { batches, truncated, droppedTiles } = packTilesIntoBatches(tiles);
  if (truncated) {
    console.warn(`[${store.jobId}] slice-vision: page too tall (${tiles.length} tiles); analyzing first ${batches.length} batches, dropped ${droppedTiles} tiles`);
  }

  const results = await Promise.all(
    batches.map((batch, bi) => {
      const images = batch.map((buf, i) => ({ label: `Part ${i + 1} of ${batch.length}`, buf }));
      const userText = buildSliceUserText(
        calibration,
        batch.length,
        batches.length > 1 ? { index: bi + 1, total: batches.length } : undefined,
      );
      return callClaudeImages({ system: SLICE_SYSTEM, userText, images, schema: SliceAnalysis, step: 'uiux', signal })
        .then((analysis) => ({ analysis, userText }));
    }),
  );

  const analysis = mergeSliceAnalyses(results.map((r) => r.analysis));
  const promptUser = results.length === 1
    ? results[0].userText
    : results.map((r, i) => `--- batch ${i + 1}/${results.length} ---\n${r.userText}`).join('\n\n');
  await store.writePrompt(
    'uiux',
    { system: SLICE_SYSTEM, user: promptUser, screenshotPath: store.screenshotPath() },
    analysis,
  );
  return { analysis, truncated };
}

/**
 * AI Visibility (Prompt 4) — proxy analysis of how readable/citable the page is to an AI
 * answer engine. Reuses the same scrape output; runs in parallel with the main analysis.
 */
export async function runAIVisibility(
  scraped: ScrapedPage,
  calibration: CalibrationT,
  strippedHtml: string,
  store: JobStore,
  signal?: AbortSignal,
): Promise<AiVisibilityT> {
  const structuredData = detectStructuredData(scraped.rawHtml);
  const userText = buildAiVisibilityUserText({
    calibration,
    metadata: scraped.metadata,
    strippedHtmlExcerpt: excerptHtml(strippedHtml),
    structuredData,
  });
  const response = await callClaude({
    system: AI_VISIBILITY_SYSTEM,
    userText,
    screenshot: scraped.screenshot,
    schema: AiVisibility,
    step: 'uiux',
    signal,
  });
  await store.writePrompt(
    'ai-visibility',
    { system: AI_VISIBILITY_SYSTEM, user: userText, screenshotPath: store.screenshotPath() },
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

interface ClaudeImagesArgs<T> {
  system: string;
  userText: string;
  images: { label: string; buf: Buffer }[];
  schema: z.ZodType<T>;
  step: StepName;
  signal?: AbortSignal;
}

export async function callClaudeImages<T>(args: ClaudeImagesArgs<T>): Promise<T> {
  const content: ({ type: 'text'; text: string } | { type: 'image'; image: Buffer })[] = [
    { type: 'text', text: args.userText },
  ];
  for (const img of args.images) {
    content.push({ type: 'text', text: img.label });
    content.push({ type: 'image', image: img.buf });
  }
  try {
    const { object } = await generateObject({
      model: MODEL,
      schema: args.schema,
      system: args.system,
      messages: [{ role: 'user', content }],
      maxRetries: 2,
      abortSignal: args.signal,
    });
    return object;
  } catch (e) {
    const code = mapClaudeError(e);
    throw new PipelineError(code, USER_MESSAGES[code], args.step, isRetryable(code), e);
  }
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
