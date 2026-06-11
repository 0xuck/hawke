import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { ADMIN_COOKIE_NAME, verifySession } from '@/lib/admin/session';
import { readStats } from '@/lib/admin/stats';
import { listReports } from '@/lib/admin/reports';
import { fetchMonthUsage } from '@/lib/admin/credits';
import { reportPermalink } from '@/lib/storage/report-key';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 20;

function parsePage(raw: string | undefined, max: number): number {
  const n = Number.parseInt(raw ?? '1', 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, Math.max(max, 1));
}

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const jar = await cookies();
  if (!verifySession(jar.get(ADMIN_COOKIE_NAME)?.value)) {
    redirect('/admin/login');
  }

  const [stats, reports, usage] = await Promise.all([readStats(), listReports(), fetchMonthUsage()]);
  const totalPages = Math.max(1, Math.ceil(reports.length / PAGE_SIZE));
  const { page: rawPage } = await searchParams;
  const page = parsePage(rawPage, totalPages);
  const startIdx = (page - 1) * PAGE_SIZE;
  const pageItems = reports.slice(startIdx, startIdx + PAGE_SIZE);

  return (
    <main className="min-h-screen bg-background px-4 py-8 sm:px-8">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <header className="flex items-center justify-between gap-3">
          <h1 className="font-heading text-2xl font-medium">Hawke admin</h1>
          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <a href="/api/admin/deploy-log?tail=300" target="_blank" rel="noopener noreferrer">
                Deploy log →
              </a>
            </Button>
            <form action="/api/admin/logout" method="POST">
              <Button type="submit" variant="outline">Sign out</Button>
            </form>
          </div>
        </header>

        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <CardTitle>Landing page visits</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-medium tabular-nums">{stats.visits.toLocaleString()}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Unique visitors</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-medium tabular-nums">{stats.unique.toLocaleString()}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Completed analyses</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-medium tabular-nums">{stats.analyses.toLocaleString()}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Anthropic API</CardTitle>
            </CardHeader>
            <CardContent>
              {usage.status === 'ok' ? (
                <>
                  <p className="text-3xl font-medium tabular-nums">
                    ${usage.spentUsd!.toFixed(2)}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">spent · current month</p>
                </>
              ) : usage.status === 'unconfigured' ? (
                <>
                  <p className="text-3xl font-medium tabular-nums">—</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    <a
                      href="https://console.anthropic.com/settings/billing"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-2 hover:text-foreground"
                    >
                      View balance in Anthropic Console
                    </a>
                  </p>
                </>
              ) : (
                <>
                  <p className="text-3xl font-medium tabular-nums">—</p>
                  <p className="mt-1 text-xs text-muted-foreground">couldn&apos;t reach Anthropic API</p>
                </>
              )}
            </CardContent>
          </Card>
        </section>

        <section>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-heading text-lg font-medium">Reports ({reports.length})</h2>
            {totalPages > 1 && (
              <p className="text-xs text-muted-foreground">Page {page} of {totalPages}</p>
            )}
          </div>
          {reports.length === 0 ? (
            <p className="text-sm text-muted-foreground">No reports yet.</p>
          ) : (
            <Card>
              <CardContent className="px-0">
                <ul className="divide-y divide-foreground/10">
                  {pageItems.map((r) => (
                    <li key={`${r.host}-${r.stamp}`}>
                      <Link
                        href={reportPermalink(r.host, r.stamp)}
                        className="flex items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">{r.host}</p>
                          <p className="truncate text-xs text-muted-foreground">{r.url}</p>
                        </div>
                        <time className="shrink-0 text-xs text-muted-foreground" dateTime={r.finishedAt}>
                          {new Date(r.finishedAt).toLocaleString()}
                        </time>
                      </Link>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          {totalPages > 1 && (
            <nav className="mt-4 flex items-center justify-between" aria-label="Reports pagination">
              {page > 1 ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/admin?page=${page - 1}`}>← Previous</Link>
                </Button>
              ) : <span />}
              {page < totalPages ? (
                <Button asChild variant="outline" size="sm">
                  <Link href={`/admin?page=${page + 1}`}>Next →</Link>
                </Button>
              ) : <span />}
            </nav>
          )}
        </section>
      </div>
    </main>
  );
}
