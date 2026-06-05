// Serves a job's stored full-page screenshot (used as report.screenshotUrl when there
// is no external CDN URL, e.g. the Playwright engine).
import { promises as fs } from 'node:fs';
import path from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const job = searchParams.get('job') ?? '';
  if (!/^[A-Za-z0-9._-]+$/.test(job)) {
    return new Response('bad request', { status: 400 });
  }
  const file = path.join(process.cwd(), 'data', 'jobs', job, '01-scrape', 'screenshot.png');
  try {
    const buf = await fs.readFile(file);
    return new Response(new Uint8Array(buf), {
      headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' },
    });
  } catch {
    return new Response('not found', { status: 404 });
  }
}
