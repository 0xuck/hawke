export interface SseEvent { event: string; data: unknown; }

export function encodeSseEvent(ev: SseEvent): string {
  return `event: ${ev.event}\ndata: ${JSON.stringify(ev.data)}\n\n`;
}

export function parseSseBuffer(buffer: string): { events: SseEvent[]; remaining: string } {
  const events: SseEvent[] = [];
  const parts = buffer.split('\n\n');
  const remaining = parts.pop() ?? '';
  for (const block of parts) {
    if (!block.trim()) continue;
    const lines = block.split('\n');
    let event = 'message';
    let dataStr = '';
    for (const line of lines) {
      if (line.startsWith('event: ')) event = line.slice(7).trim();
      else if (line.startsWith('data: ')) dataStr += line.slice(6);
    }
    if (!dataStr) continue;
    try {
      const data = JSON.parse(dataStr);
      events.push({ event, data });
    } catch {
      // Drop malformed frames silently; partial frames should not appear here.
    }
  }
  return { events, remaining };
}

export function encodeSseBytes(ev: SseEvent): Uint8Array {
  return new TextEncoder().encode(encodeSseEvent(ev));
}
