'use client';

import { useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { cn } from '@/lib/utils';
import type { ReportT } from '@/lib/schemas/report';
import { Dropdown } from './dropdown';
import { OutputBox } from './output-box';
import { SectionBox, type BoxSuggestion } from './section-box';
import { AiVisibilityBox } from './ai-visibility-box';
import type { SuggestionPriority } from './suggestion-item';
import type { AiVisibilityT } from '@/lib/schemas/report';
import { ShareLinkButton } from './share-link-button';
import { CopyToast } from './copy-toast';

const panel = 'bg-bg-panel rounded-2xl';
const gutter = cn(panel, 'hidden xl:block xl:flex-1');

type DimKey =
  | 'funnel_logic' | 'message_hierarchy' | 'content_completeness' | 'navigation'
  | 'visual_hierarchy' | 'cta_clarity' | 'whitespace' | 'visual_consistency';

const UI_DIMS: DimKey[] = ['funnel_logic', 'message_hierarchy', 'content_completeness', 'navigation'];
const UX_DIMS: DimKey[] = ['visual_hierarchy', 'cta_clarity', 'whitespace', 'visual_consistency'];
const DIM_LABEL: Record<DimKey, string> = {
  funnel_logic: 'Funnel Logic',
  message_hierarchy: 'Message Hierarchy',
  content_completeness: 'Content Completeness',
  navigation: 'Navigation',
  visual_hierarchy: 'Visual Hierarchy',
  cta_clarity: 'CTA Clarity',
  whitespace: 'Whitespace',
  visual_consistency: 'Visual Consistency',
};

const avg = (ns: number[]) => (ns.length ? Math.round(ns.reduce((a, b) => a + b, 0) / ns.length) : 0);
const truncate = (s: string, n = 230) =>
  s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';
const cleanUrl = (u: string) => u.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');
const firstSentence = (s: string) => (s.match(/^[^.!?]*[.!?]?/)?.[0] ?? s).trim();

/** A very short digest compiled from the group's suggestions: the top recommendation
 * of its two weakest dimensions, condensed to their first clause. */
function groupSummary(report: ReportT, dims: DimKey[]): string {
  const ordered = [...dims].sort((a, b) => report.dimensions[a].score - report.dimensions[b].score);
  const recs = ordered
    .map((k) => report.dimensions[k].recommendations[0])
    .filter(Boolean)
    .map((r) => truncate(firstSentence(r), 120))
    .slice(0, 2);
  return recs.length ? truncate(recs.join('; '), 230) : 'No priority suggestions for this group.';
}

const AI_SIGNALS: [keyof AiVisibilityT['signals'], string][] = [
  ['structural_clarity', 'Structural Clarity'],
  ['answerability', 'Answerability'],
  ['factual_density', 'Factual Density'],
  ['metadata_quality', 'Metadata Quality'],
  ['entity_clarity', 'Entity Clarity'],
];

function DimensionGrid({ report, dims }: { report: ReportT; dims: DimKey[] }) {
  return (
    <div className="grid grid-cols-1 gap-px lg:grid-cols-2">
      {dims.map((key) => {
        const d = report.dimensions[key];
        return (
          <OutputBox
            key={key}
            title={DIM_LABEL[key]}
            overall={d.score}
            description={d.reasoning}
            suggestionsHeading
            suggestions={d.recommendations.map((text) => ({ priority: 'improvement' as SuggestionPriority, text }))}
          />
        );
      })}
    </div>
  );
}

export function ReportPage({ report, onReset }: { report: ReportT; onReset?: () => void }) {
  const router = useRouter();
  const uiScore = avg(UI_DIMS.map((k) => report.dimensions[k].score));
  const uxScore = avg(UX_DIMS.map((k) => report.dimensions[k].score));
  const overall = avg([uiScore, uxScore]);
  const findings = report.overall.top_findings.map((f) => ({ priority: f.priority as SuggestionPriority, text: f.text }));
  const [toastOpen, setToastOpen] = useState(false);
  const handleReset = onReset ?? (() => router.push('/'));

  async function handleShareLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setToastOpen(true);
    } catch (err) {
      console.warn('Failed to copy link to clipboard:', err);
    }
  }

  return (
    <main className="flex h-screen flex-col gap-px overflow-hidden bg-bg-page p-px font-sans text-text-strong-950">
      {/* Header */}
      <header className="flex shrink-0 gap-px">
        <div className={gutter} />
        <div className={cn(panel, 'flex w-full items-center gap-3 p-6 sm:p-8 xl:w-[1200px] xl:flex-none')}>
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-2 -mx-2 -my-1 px-2 py-1 rounded-md hover:bg-bg-weak-50 focus-visible:bg-bg-weak-50 focus-visible:outline-none transition-colors"
          >
            <Image src="/redesign/hawke-mark.svg" alt="" width={40} height={32} className="h-7 w-auto" priority />
            <span className="font-display text-2xl leading-none tracking-[-0.192px] sm:text-[32px]">Hawke</span>
          </button>
          <span className="-translate-y-1 rounded-full bg-stroke-soft-200 px-2 py-0.5 text-[11px] font-medium uppercase leading-3 tracking-[0.22px] text-faded-dark">
            Alpha
          </span>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-10 items-center rounded-[10px] border border-stroke-soft-200 px-3 text-sm font-medium text-text-sub-600 transition-colors hover:bg-bg-weak-50"
            >
              Analyze Another
            </button>
            <ShareLinkButton onClick={handleShareLink} />
          </div>
        </div>
        <div className={gutter} />
      </header>

      {/* Scrollable report — clipped to its rounded mask. */}
      <section className="flex min-h-0 flex-1 gap-px">
        <div className={gutter} />
        <div
          className="no-scrollbar min-h-0 w-full overflow-y-auto rounded-t-2xl xl:w-[1200px] xl:flex-none"
          style={{
            maskImage: 'linear-gradient(to bottom, #000 0, #000 calc(100% - 28px), transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to bottom, #000 0, #000 calc(100% - 28px), transparent 100%)',
          }}
        >
          <div className="flex flex-col gap-px pb-8">
            {/* 1. Overall */}
            <Dropdown
              defaultOpen
              title={<>Overall Analysis of <span className="text-text-strong-950">{cleanUrl(report.url)}</span></>}
            >
              {report.overall.summary ? (
                <OutputBox
                  title="Summary"
                  description={report.overall.summary}
                  overall={overall}
                  ux={uxScore}
                  ui={uiScore}
                  suggestionsHeading
                  suggestionsTitle="Top Findings"
                  suggestions={findings}
                />
              ) : (
                <OutputBox title="Top Findings" overall={overall} ux={uxScore} ui={uiScore} suggestions={findings} />
              )}

              <Dropdown level="h2" score={uiScore} title="UX Analysis" description={groupSummary(report, UI_DIMS)}>
                <DimensionGrid report={report} dims={UI_DIMS} />
              </Dropdown>

              <Dropdown level="h2" score={uxScore} title="UI Analysis" description={groupSummary(report, UX_DIMS)}>
                <DimensionGrid report={report} dims={UX_DIMS} />
              </Dropdown>
            </Dropdown>

            {/* 2. Detailed Section Analysis */}
            <Dropdown title="Detailed Section Analysis">
              <div className="flex flex-col gap-px">
                {report.sections.map((s, i) => {
                  const ui = s.content?.score ?? 0;
                  const ux = s.uiux?.score ?? 0;
                  const uiSug: BoxSuggestion[] = (s.ui_suggestions ?? []).map((f) => ({ priority: f.priority, text: f.text }));
                  const uxSug: BoxSuggestion[] = (s.ux_suggestions ?? []).map((f) => ({ priority: f.priority, text: f.text }));
                  // Fallback for older reports / non-slice paths: a single combined note.
                  const fallback: BoxSuggestion[] = !uiSug.length && !uxSug.length
                    ? (s.suggestions ?? []).map((text) => ({ priority: 'important' as SuggestionPriority, text }))
                    : [];
                  return (
                    <SectionBox
                      key={i}
                      name={s.name}
                      overall={avg([ui, ux])}
                      ui={ui}
                      ux={ux}
                      description={s.content?.reasoning || s.role}
                      uxSuggestions={uxSug.length ? uxSug : fallback}
                      uiSuggestions={uiSug}
                    />
                  );
                })}
              </div>
            </Dropdown>

            {/* 3. AI Visibility (additive module) */}
            {report.ai_visibility && (
              <Dropdown title="AI Visibility">
                <AiVisibilityBox
                  score={report.ai_visibility.ai_visibility_score}
                  summary={report.ai_visibility.summary}
                  signals={AI_SIGNALS.map(([key, heading]) => ({
                    heading,
                    suggestions: report.ai_visibility!.signals[key].suggestions.map((s) => ({
                      priority: s.priority,
                      text: s.text,
                    })),
                  }))}
                />
              </Dropdown>
            )}
          </div>
        </div>
        <div className={gutter} />
      </section>

      <CopyToast show={toastOpen} onHide={() => setToastOpen(false)} />
    </main>
  );
}
