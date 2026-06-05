import { describe, expect, it, afterEach } from 'vitest';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { JobStore } from './job-store';

describe('JobStore', () => {
  const createdDirs: string[] = [];

  afterEach(async () => {
    for (const dir of createdDirs) {
      await fs.rm(dir, { recursive: true, force: true });
    }
    createdDirs.length = 0;
  });

  it('init() creates a job directory with meta.json and a sortable id', async () => {
    const store = await JobStore.init('https://stripe.com');
    createdDirs.push(store.rootDir);

    expect(store.jobId).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}_stripe-com$/);
    const meta = JSON.parse(await fs.readFile(path.join(store.rootDir, 'meta.json'), 'utf-8'));
    expect(meta.url).toBe('https://stripe.com');
    expect(meta.jobId).toBe(store.jobId);
    expect(meta.status).toBe('running');
  });

  it('init() handles URLs with paths and ports', async () => {
    const store = await JobStore.init('https://www.example.com:8080/some/path?q=1');
    createdDirs.push(store.rootDir);
    expect(store.jobId).toMatch(/_www-example-com$/);
  });

  it('finalize() updates meta.json status', async () => {
    const store = await JobStore.init('https://stripe.com');
    createdDirs.push(store.rootDir);
    await store.finalize('success');
    const meta = JSON.parse(await fs.readFile(path.join(store.rootDir, 'meta.json'), 'utf-8'));
    expect(meta.status).toBe('success');
    expect(meta.finishedAt).toBeDefined();
  });

  it('creates the expected subdirectory structure', async () => {
    const store = await JobStore.init('https://example.com');
    createdDirs.push(store.rootDir);
    const dirs = ['01-scrape', '02-parse', '03-prompts/1-identity', '03-prompts/2-content', '03-prompts/3-uiux'];
    for (const d of dirs) {
      const stat = await fs.stat(path.join(store.rootDir, d));
      expect(stat.isDirectory()).toBe(true);
    }
  });

  it('writeScrape persists dom-blocks.json and action-screenshot.json', async () => {
    const store = await JobStore.init('https://example.com');
    createdDirs.push(store.rootDir);
    const blocks = [{ index: 0, tag: 'section', id: '', className: '', role: '', snippet: 'hi', top: 0, bottom: 0.4 }];
    await store.writeScrape(
      {
        screenshot: Buffer.from('x'),
        rawHtml: '<html></html>',
        metadata: { title: 't' },
        domBlocks: blocks,
        actionScreenshotUrl: 'https://cdn/a.png',
        actionScreenshotWidth: 1200,
        actionScreenshotHeight: 9000,
      },
      '',
    );
    const dir = path.join(store.rootDir, '01-scrape');
    expect(JSON.parse(await fs.readFile(path.join(dir, 'dom-blocks.json'), 'utf-8'))).toEqual(blocks);
    expect(JSON.parse(await fs.readFile(path.join(dir, 'action-screenshot.json'), 'utf-8'))).toEqual({
      url: 'https://cdn/a.png',
      width: 1200,
      height: 9000,
    });
  });
});
