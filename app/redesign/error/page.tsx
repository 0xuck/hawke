'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { ErrorPage } from '@/components/redesign/error-page';

// Preview the error screen in isolation (mirrors /redesign/report). Pass ?code=SCRAPE_TIMEOUT
// (or any ErrorCode) to preview a specific code+reason; defaults to a sample.
function ErrorPreview() {
  const code = useSearchParams().get('code') ?? 'SCRAPE_TIMEOUT';
  return <ErrorPage code={code} onRetry={() => {}} onReset={() => {}} />;
}

export default function ErrorPreviewPage() {
  return (
    <Suspense fallback={null}>
      <ErrorPreview />
    </Suspense>
  );
}
