// EXPERIMENTAL (section-boundary harness) — temporary route. Remove once a method is chosen.
import { promises as fs } from 'node:fs';
import path from 'node:path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const job = searchParams.get('job') ?? '';
  // Guard against path traversal; job ids are timestamp_slug only.
  if (!/^[A-Za-z0-9._-]+$/.test(job)) {
    return Response.json({ error: 'invalid job id' }, { status: 400 });
  }
  const file = path.join(process.cwd(), 'data', 'jobs', job, 'sections-experiment.json');
  try {
    const data = JSON.parse(await fs.readFile(file, 'utf-8'));
    return Response.json(data);
  } catch {
    return Response.json({ error: 'sections-experiment.json not found for this job' }, { status: 404 });
  }
}
