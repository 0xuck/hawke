import { runPipeline } from '@/lib/pipeline/orchestrator';
import { encodeSseBytes } from '@/lib/sse';
import { isRateLimited } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

// Max 5 analyses per IP per hour.
const MAX_REQUESTS = 5;
const WINDOW_MS = 60 * 60_000;
const MAX_BODY_BYTES = 4_096;

function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    ?? req.headers.get('x-real-ip')
    ?? 'unknown';
}

interface Body { url?: string; }

export async function POST(req: Request) {
  // Rate limit by IP.
  const ip = clientIp(req);
  if (isRateLimited(ip, MAX_REQUESTS, WINDOW_MS)) {
    return new Response(JSON.stringify({ error: 'Rate limit exceeded. Try again later.' }), {
      status: 429,
      headers: { 'Retry-After': '3600' },
    });
  }

  // Reject oversized payloads.
  const cl = parseInt(req.headers.get('content-length') ?? '0', 10);
  if (cl > MAX_BODY_BYTES) {
    return new Response(JSON.stringify({ error: 'Payload too large' }), { status: 413 });
  }

  let body: Body;
  try {
    body = (await req.json()) as Body;
  } catch {
    return new Response(JSON.stringify({ error: 'Invalid JSON' }), { status: 400 });
  }
  const url = body.url;
  if (!url || typeof url !== 'string') {
    return new Response(JSON.stringify({ error: 'Missing url' }), { status: 400 });
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of runPipeline(url)) {
          controller.enqueue(encodeSseBytes(event));
        }
      } catch (e) {
        console.error('Stream error:', e);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
