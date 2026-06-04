'use client';

import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { AlertCircle } from 'lucide-react';
import { errorTitle } from '@/lib/client/error-titles';

interface Props {
  code: string;
  message: string;
  retryable: boolean;
  onRetry?: () => void;
  onReset: () => void;
}

export function ErrorState({ code, message, retryable, onRetry, onReset }: Props) {
  return (
    <div className="flex flex-col gap-3">
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>{errorTitle(code)}</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
      </Alert>
      <div className="flex gap-2">
        {retryable && onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>Retry</Button>
        )}
        <Button variant="ghost" size="sm" onClick={onReset}>Try another URL</Button>
      </div>
    </div>
  );
}
