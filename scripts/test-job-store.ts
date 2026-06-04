import { JobStore } from '@/lib/storage/job-store';

async function main() {
  const store = await JobStore.init('https://example.com');
  console.log(`Created job: ${store.jobId}`);
  console.log(`Location: ${store.rootDir}`);

  await store.writeMetrics({ smoke: 'test', timestamp: Date.now() });
  await store.finalize('success');

  console.log('OK - inspect with:');
  console.log(`  ls ${store.rootDir}`);
  console.log(`  cat ${store.rootDir}/meta.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
