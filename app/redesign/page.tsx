'use client';

import { useState } from 'react';
import { LinkInput } from '@/components/redesign/link-input';
import { Button } from '@/components/redesign/button';
import { FlowStep, FLOW_STEPS } from '@/components/redesign/flow-step';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-medium text-text-sub-600">{label}</span>
      <div className="w-[300px]">{children}</div>
    </div>
  );
}

export default function RedesignPreview() {
  const [value, setValue] = useState('');

  return (
    <main className="min-h-screen bg-bg-weak-50 px-8 py-16">
      <div className="mx-auto flex max-w-3xl flex-col gap-10">
        <header className="flex flex-col gap-1">
          <h1 className="text-lg font-semibold text-text-strong-950">Redesign — Link Input</h1>
          <p className="text-sm text-text-sub-600">
            Figma node 199692:742. Hover &amp; focus are interactive; type to see the
            filled state.
          </p>
        </header>

        <Row label="Interactive (default → hover → focus → filled)">
          <LinkInput value={value} onChange={(e) => setValue(e.target.value)} />
        </Row>

        <Row label="Filled">
          <LinkInput defaultValue="www.example.com" />
        </Row>

        <Row label="Error">
          <LinkInput defaultValue="www.example.com" error />
        </Row>

        <Row label="Button (default → hover → focus)">
          <Button>Learn now</Button>
        </Row>

        <Row label="Button — disabled">
          <Button disabled>Learn now</Button>
        </Row>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-text-sub-600">Flow — scrape/analyze steps</span>
          <div className="flex flex-col gap-8">
            {FLOW_STEPS.map((s) => (
              <FlowStep key={s.word} {...s} />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
