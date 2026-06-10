import { promises as fs } from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.join(process.cwd(), 'data');
const STATS_PATH = path.join(DATA_DIR, 'stats.json');
const JOBS_ROOT = path.join(DATA_DIR, 'jobs');

export interface Stats {
  visits: number;
  unique: number;
  analyses: number;
}

const EMPTY: Stats = { visits: 0, unique: 0, analyses: 0 };

/** Count successful jobs on disk — used to seed `analyses` when stats.json is missing,
 *  so historical jobs (predating this counter) aren't lost. */
async function countSuccessfulJobs(): Promise<number> {
  let entries: string[];
  try {
    entries = await fs.readdir(JOBS_ROOT);
  } catch {
    return 0;
  }
  let n = 0;
  await Promise.all(entries.map(async (jobId) => {
    try {
      const meta = JSON.parse(await fs.readFile(path.join(JOBS_ROOT, jobId, 'meta.json'), 'utf-8')) as { status?: string };
      if (meta.status === 'success') n++;
    } catch {
      // Skip unreadable jobs.
    }
  }));
  return n;
}

async function readFromDisk(): Promise<Stats | null> {
  try {
    const raw = await fs.readFile(STATS_PATH, 'utf-8');
    const json = JSON.parse(raw) as Partial<Stats>;
    return {
      visits: typeof json.visits === 'number' ? json.visits : 0,
      unique: typeof json.unique === 'number' ? json.unique : 0,
      analyses: typeof json.analyses === 'number' ? json.analyses : 0,
    };
  } catch {
    return null;
  }
}

async function writeToDisk(stats: Stats): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = `${STATS_PATH}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(stats));
  await fs.rename(tmp, STATS_PATH);
}

/** Resolves the current Stats baseline: either the existing stats.json, or a fresh one
 *  seeded with `analyses = <successful jobs already on disk>` for the first run. */
async function loadBaseline(): Promise<Stats> {
  const existing = await readFromDisk();
  if (existing) return existing;
  const seed = await countSuccessfulJobs();
  return { ...EMPTY, analyses: seed };
}

export async function readStats(): Promise<Stats> {
  const existing = await readFromDisk();
  if (existing) return existing;
  // First read ever — persist the baseline so the seed sticks even without a write.
  const seeded = await loadBaseline();
  await writeToDisk(seeded).catch((e) => console.error('[admin/stats] seed write failed:', e));
  return seeded;
}

// Serialize writers in this process so two concurrent reads don't read+write the same value.
// Cross-process safety isn't a goal for v1 — one Node process owns data/.
let chain: Promise<void> = Promise.resolve();

async function update(mut: (s: Stats) => Stats): Promise<void> {
  chain = chain.then(async () => {
    const current = await loadBaseline();
    await writeToDisk(mut(current));
  }).catch((e) => {
    console.error('[admin/stats] write failed:', e);
  });
  return chain;
}

/** Records a visit. Pass `isNewVisitor: true` the first time a browser is seen
 *  (no visitor cookie) so the unique counter advances too. */
export function recordVisit(isNewVisitor: boolean): Promise<void> {
  return update((s) => ({
    ...s,
    visits: s.visits + 1,
    unique: isNewVisitor ? s.unique + 1 : s.unique,
  }));
}

export function incrementAnalyses(): Promise<void> {
  return update((s) => ({ ...s, analyses: s.analyses + 1 }));
}
