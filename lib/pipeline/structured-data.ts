/** Detect JSON-LD and microdata structured-data on the page and summarise it for the
 * AI-visibility prompt. No structured data is itself a meaningful signal. Env-free. */
export function detectStructuredData(html: string): string {
  const ldTypes = new Set<string>();
  const ldBlocks = html.match(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi) || [];
  for (const block of ldBlocks) {
    const types = block.match(/"@type"\s*:\s*"([^"]+)"/g) || [];
    for (const t of types) {
      const m = t.match(/"@type"\s*:\s*"([^"]+)"/);
      if (m) ldTypes.add(m[1]);
    }
  }
  const microTypes = new Set<string>();
  const items = html.match(/itemtype\s*=\s*["']([^"']+)["']/gi) || [];
  for (const it of items) {
    const m = it.match(/itemtype\s*=\s*["']([^"']+)["']/i);
    if (m) microTypes.add(m[1].split('/').pop() || m[1]);
  }
  const parts: string[] = [];
  if (ldTypes.size) parts.push(`JSON-LD: ${[...ldTypes].join(', ')}`);
  if (microTypes.size) parts.push(`microdata: ${[...microTypes].join(', ')}`);
  return parts.length ? parts.join('; ') : 'None found.';
}
