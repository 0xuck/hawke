'use client';

import { useState, type FormEvent } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

interface Props { onSubmit: (url: string) => void; disabled?: boolean; }

const PLACEHOLDERS = ['e.g. stripe.com', 'e.g. linear.app', 'e.g. vercel.com'];

export function UrlInputForm({ onSubmit, disabled }: Props) {
  const [value, setValue] = useState('');
  const placeholder = PLACEHOLDERS[0];

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    onSubmit(value.trim());
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full max-w-2xl flex-col gap-3 sm:flex-row">
      <Input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        className="text-base"
        autoFocus
      />
      <Button type="submit" disabled={disabled || !value.trim()} size="lg">
        Analyze
      </Button>
    </form>
  );
}
