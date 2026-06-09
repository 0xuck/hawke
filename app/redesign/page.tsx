'use client';

import { useState } from 'react';
import { LinkInput } from '@/components/redesign/link-input';
import { Button } from '@/components/redesign/button';
import { FlowStep, FLOW_STEPS } from '@/components/redesign/flow-step';
import { DonutGraph } from '@/components/redesign/donut-graph';
import { OutputBox } from '@/components/redesign/output-box';
import { SectionBox } from '@/components/redesign/section-box';
import { Dropdown } from '@/components/redesign/dropdown';
import { FormHeaderButton } from '@/components/redesign/form-header-button';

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
          <span className="text-xs font-medium text-text-sub-600">Donut graph</span>
          <div className="flex items-end gap-6">
            <DonutGraph value={25} />
            <DonutGraph value={50} />
            <DonutGraph value={85} />
            <DonutGraph value={100} />
            <div className="flex flex-col items-center gap-2">
              <DonutGraph value={100} label="Overall" />
              <div className="flex gap-3">
                <DonutGraph value={25} size={42} label="UX" />
                <DonutGraph value={25} size={42} label="UI" />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-text-sub-600">OutputBox</span>
          <OutputBox
            title="Top Findings"
            overall={100}
            ux={25}
            ui={25}
            suggestions={[
              { priority: 'critical', text: "Consider adding mid-funnel qualification gates (e.g., quiz in 'Tell us about your business' section) to warm leads before final CTA" },
              { priority: 'critical', text: 'Tighten the hero value proposition — lead with the outcome, not the mechanism.' },
              { priority: 'important', text: 'Add clearer segment-specific CTAs within each use-case section for faster conversion from target audiences' },
              { priority: 'important', text: 'Surface social proof above the fold to build trust earlier in the funnel.' },
              { priority: 'improvement', text: 'Consider tightening vertical rhythm between sections for a calmer scroll.' },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-text-sub-600">SectionBox (OutputBoxes 2)</span>
          <SectionBox
            name="Header & Navigation"
            overall={86}
            ui={82}
            ux={90}
            description="Site-wide wayfinding and account access. Navigation covers key product categories, resources, and account actions; clear and scannable."
            uxSuggestions={[
              { priority: 'critical', text: 'Reduce the number of top-level nav items; group secondary links under a single menu.' },
              { priority: 'improvement', text: 'Add an active state to the current section in the nav.' },
            ]}
            uiSuggestions={[
              { priority: 'important', text: 'Increase tap targets on mobile for the account actions.' },
            ]}
          />
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-text-sub-600">Form header buttons</span>
          <div className="flex gap-3">
            <FormHeaderButton />
            <FormHeaderButton open />
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-text-sub-600">Dropdown (click the chevron — 300ms)</span>
          <Dropdown title={<>Overall Analysis of <span className="text-text-strong-950">stripe.com</span></>} defaultOpen>
            <OutputBox
              title="Top Findings"
              overall={85}
              ux={78}
              ui={91}
              suggestions={[
                { priority: 'critical', text: 'Tighten the hero value proposition — lead with the outcome, not the mechanism.' },
                { priority: 'important', text: 'Add clearer segment-specific CTAs within each use-case section.' },
                { priority: 'improvement', text: 'Consider tightening vertical rhythm between sections for a calmer scroll.' },
              ]}
            />
          </Dropdown>
          <Dropdown level="h2" score={85} title="UX" description="Clear conversion funnel from hero CTA to product showcase, use-case sections, trust signals, and final CTAs.">
            <OutputBox title="Visual hierarchy" overall={78} suggestions={[{ priority: 'important', text: 'Increase contrast on secondary CTAs.' }]} />
          </Dropdown>
        </div>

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
