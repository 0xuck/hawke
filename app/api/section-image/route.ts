// EXPERIMENTAL (section-boundary harness) — temporary route. Remove once a method is chosen.
import { promises as fs } from 'node:fs';
import path from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const METHODS = new Set(['geometry', 'vision', 'pixel']);

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const job = searchParams.get('job') ?? '';
  const method = searchParams.get('method') ?? '';
  const i = searchParams.get('i') ?? '';
  if (!/^[A-Za-z0-9._-]+$/.test(job)) {
    return new Response('bad request', { status: 400 });
  }
  // `full` serves the content-capped full screenshot used as the crop source.
  const file =
    method === 'full'
      ? path.join(process.cwd(), 'data', 'jobs', job, '01-scrape', 'screenshot.png')
      : path.join(process.cwd(), 'data', 'jobs', job, 'crops', `${method}-${i}.png`);
  if (method !== 'full' && (!METHODS.has(method) || !/^\d+$/.test(i))) {
    return new Response('bad request', { status: 400 });
  }
  try {
    const buf = await fs.readFile(file);
    return new Response(new Uint8Array(buf), {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
    });
  } catch {
    return new Response('not found', { status: 404 });
  }
}
