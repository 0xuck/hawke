// Fetches the current calendar-month Anthropic API usage (in USD) via the Admin API.
// Returns null when admin credentials aren't configured — the dashboard then shows
// a static "view in Console" notice instead.

interface UsageResult {
  spentUsd: number | null;
  periodStart: string;
  periodEnd: string;
  /** True when credentials are present and the call succeeded; false when no
   *  credentials were configured; null when credentials were present but the
   *  upstream call failed (network, auth, etc.). */
  status: 'ok' | 'unconfigured' | 'error';
  errorMessage?: string;
}

const ADMIN_KEY = process.env.ANTHROPIC_ADMIN_API_KEY;
const ORG_ID = process.env.ANTHROPIC_ORG_ID;

function monthBounds(): { start: string; end: string } {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return { start: start.toISOString(), end: next.toISOString() };
}

export async function fetchMonthUsage(): Promise<UsageResult> {
  if (!ADMIN_KEY || !ORG_ID) {
    return { spentUsd: null, periodStart: '', periodEnd: '', status: 'unconfigured' };
  }
  const { start, end } = monthBounds();
  try {
    // Anthropic's Admin API — schema may shift; treat any non-2xx as 'error'.
    const url =
      `https://api.anthropic.com/v1/organizations/${ORG_ID}/usage_report` +
      `?starting_at=${encodeURIComponent(start)}` +
      `&ending_at=${encodeURIComponent(end)}`;
    const res = await fetch(url, {
      headers: {
        'x-api-key': ADMIN_KEY,
        'anthropic-version': '2023-06-01',
      },
      // No caching — admin page reloads each visit.
      cache: 'no-store',
    });
    if (!res.ok) {
      return {
        spentUsd: null,
        periodStart: start,
        periodEnd: end,
        status: 'error',
        errorMessage: `HTTP ${res.status}`,
      };
    }
    const body = await res.json();
    // Defensive shape extraction — the API can return either an array of line items
    // each with a `cost.amount` or an aggregated `total_cost_usd`. Probe both.
    let cents = 0;
    if (typeof body.total_cost_usd === 'number') {
      return { spentUsd: body.total_cost_usd, periodStart: start, periodEnd: end, status: 'ok' };
    }
    const items: unknown[] = Array.isArray(body?.data) ? body.data : Array.isArray(body) ? body : [];
    for (const item of items) {
      const cost = (item as { cost?: { amount?: number; currency?: string } })?.cost;
      if (typeof cost?.amount === 'number') {
        // Heuristic: if it's < 100 it's already in USD; otherwise treat as cents.
        cents += cost.amount > 100 ? cost.amount : cost.amount * 100;
      }
    }
    return { spentUsd: cents / 100, periodStart: start, periodEnd: end, status: 'ok' };
  } catch (e) {
    return {
      spentUsd: null,
      periodStart: start,
      periodEnd: end,
      status: 'error',
      errorMessage: (e as Error).message,
    };
  }
}

export type { UsageResult };
