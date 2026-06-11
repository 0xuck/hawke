import { cookies } from 'next/headers';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { ADMIN_COOKIE_NAME, verifySession } from '@/lib/admin/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// scripts/vps-deploy.sh writes here; the host bind mount makes it the same file.
const LOG_PATH = path.join(process.cwd(), 'data', 'deploy.log');
const MAX_TAIL_LINES = 1000;
const DEFAULT_TAIL_LINES = 200;

/**
 * Plain-text streaming view of the most recent deploy log. Admin-cookie gated.
 * Query: ?tail=N (default 200, max 1000).
 */
export async function GET(req: Request) {
  const jar = await cookies();
  if (!verifySession(jar.get(ADMIN_COOKIE_NAME)?.value)) {
    return new Response('Unauthorized', { status: 401 });
  }

  const tailParam = new URL(req.url).searchParams.get('tail');
  const parsed = tailParam ? Number.parseInt(tailParam, 10) : DEFAULT_TAIL_LINES;
  const tailN = Number.isFinite(parsed) && parsed > 0
    ? Math.min(parsed, MAX_TAIL_LINES)
    : DEFAULT_TAIL_LINES;

  try {
    const [raw, info] = await Promise.all([readFile(LOG_PATH, 'utf-8'), stat(LOG_PATH)]);
    const lines = raw.split('\n');
    const tail = lines.slice(-tailN).join('\n');
    const header =
      `# Hawke deploy log — last ${tailN} lines (file: ${LOG_PATH}, ` +
      `size: ${info.size} bytes, modified: ${info.mtime.toISOString()})\n` +
      `# Refresh this page to see new lines. Run on the VPS: \`hawke-deploy\`\n\n`;
    return new Response(header + tail, {
      status: 200,
      headers: {
        'content-type': 'text/plain; charset=utf-8',
        'cache-control': 'no-store',
      },
    });
  } catch (e) {
    return new Response(
      `# No deploy log yet. Run \`hawke-deploy\` on the VPS to create ${LOG_PATH}.\n` +
        `# (${(e as Error).message})\n`,
      { status: 200, headers: { 'content-type': 'text/plain; charset=utf-8' } },
    );
  }
}
