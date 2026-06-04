import { generateObject } from 'ai';
import { anthropic } from '@ai-sdk/anthropic';
import type { z } from 'zod';
import { Calibration, type CalibrationT } from '@/lib/schemas/report';
import type { TechnicalMetrics } from '@/lib/schemas/metrics';
import type { ScrapedPage } from './scrape';
import { ErrorCode, PipelineError, USER_MESSAGES, type StepName } from '@/lib/errors';
import { IDENTITY_SYSTEM, buildIdentityUserText, excerptHtml } from '@/lib/prompts/identity';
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
  } catch (e: any) {
    const code = mapClaudeError(e);
    throw new PipelineError(code, USER_MESSAGES[code], args.step, isRetryable(code), e);
  }
}

function mapClaudeError(e: any): ErrorCode {
  if (e?.name === 'AbortError' || String(e).includes('aborted')) return ErrorCode.PIPELINE_TIMEOUT;
  const status = e?.statusCode ?? e?.status;
  if (status === 429) return ErrorCode.CLAUDE_RATE_LIMIT;
  if (typeof status === 'number' && status >= 500) return ErrorCode.CLAUDE_API_ERROR;
  if (e?.name === 'AI_NoObjectGeneratedError') return ErrorCode.CLAUDE_SCHEMA_INVALID;
  return ErrorCode.CLAUDE_API_ERROR;
}

function isRetryable(code: ErrorCode): boolean {
  return code === ErrorCode.CLAUDE_RATE_LIMIT
    || code === ErrorCode.CLAUDE_API_ERROR
    || code === ErrorCode.CLAUDE_SCHEMA_INVALID
    || code === ErrorCode.PIPELINE_TIMEOUT;
}
