import { runPipeline } from '@/lib/pipeline/orchestrator';
import { encodeSseBytes } from '@/lib/sse';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Headroom for the heavier serverless path: Chromium cold-start + full scroll-through
// on tall/lazy pages. Under Fluid Compute's 300s ceiling.
export const maxDuration = 300;

interface Body { url?: string; engine?: string; }

export async function POST(req: Request) {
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
  const engine = body.engine === 'playwright' ? 'playwright' : 'firecrawl';

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        for await (const event of runPipeline(url, { engine })) {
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
