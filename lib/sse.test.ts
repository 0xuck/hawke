import { describe, expect, it } from 'vitest';
import { encodeSseEvent, parseSseBuffer } from './sse';

describe('encodeSseEvent', () => {
  it('formats event and data lines', () => {
    const out = encodeSseEvent({ event: 'step', data: { step: 'scrape', status: 'started' } });
    expect(out).toBe('event: step\ndata: {"step":"scrape","status":"started"}\n\n');
  });
});

describe('parseSseBuffer', () => {
  it('parses a single complete event', () => {
    const { events, remaining } = parseSseBuffer('event: step\ndata: {"step":"scrape","status":"done"}\n\n');
    expect(events).toEqual([{ event: 'step', data: { step: 'scrape', status: 'done' } }]);
    expect(remaining).toBe('');
  });

  it('keeps partial trailing event in remaining buffer', () => {
    const { events, remaining } = parseSseBuffer('event: step\ndata: {"step":"scrape","status":"done"}\n\nevent: step\ndata: {"step":"p');
    expect(events.length).toBe(1);
    expect(remaining).toContain('event: step\ndata: {"step":"p');
  });

  it('parses multiple events in one buffer', () => {
    const buf = 'event: a\ndata: {"x":1}\n\nevent: b\ndata: {"y":2}\n\n';
    const { events, remaining } = parseSseBuffer(buf);
    expect(events.length).toBe(2);
    expect(remaining).toBe('');
  });
});
