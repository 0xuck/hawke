import { parseSseBuffer, type SseEvent } from '@/lib/sse';

export interface AnalyzeOptions {
  onEvent: (ev: SseEvent) => void;
  signal?: AbortSignal;
  engine?: 'firecrawl' | 'playwright';
}

export async function streamAnalyze(url: string, opts: AnalyzeOptions): Promise<void> {
  const res = await fetch('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url, engine: opts.engine ?? 'firecrawl' }),
    signal: opts.signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(`Request failed: ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const { events, remaining } = parseSseBuffer(buffer);
    buffer = remaining;
    for (const ev of events) opts.onEvent(ev);
  }
}
