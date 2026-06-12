import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadReport } from '@/lib/storage/report-store';

export const alt = 'Hawke — landing page audit report';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const UX_DIMS = ['funnel_logic', 'message_hierarchy', 'content_completeness', 'navigation'] as const;
const UI_DIMS = ['visual_hierarchy', 'cta_clarity', 'whitespace', 'visual_consistency'] as const;
const avg = (ns: number[]) => Math.round(ns.reduce((a, b) => a + b, 0) / Math.max(1, ns.length));
const cleanUrl = (u: string) =>
  u.replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/$/, '');

// The compact mark used as the top-left logo glyph.
const HAWKE_MARK_PATHS = [
  'M14.7937 19.2998H9.70763C7.48172 19.2998 5.44594 20.5574 4.45046 22.5497L-3.05176e-06 31.4493C3.08558 31.8988 6.23499 31.5688 9.16031 30.4877L9.20921 30.4701L14.7937 19.3012V19.2998Z',
  'M24.5909 12.3436H29.677C31.9029 12.3436 33.9387 11.0861 34.9342 9.09374L39.3846 0.195533C36.299 -0.253995 33.1496 0.0760213 30.2243 1.15706L30.1754 1.17472L24.5909 12.3436Z',
  'M15.2296 13.2141C15.8937 14.5423 17.2505 15.3803 18.7349 15.3803H20.1826V16.2617H11.6674C9.44144 16.2617 7.40567 15.0041 6.41019 13.0118L0 0.195467C3.08558 -0.254061 6.23499 0.0759548 9.16032 1.15699L9.20921 1.17465L15.2296 13.2141Z',
  'M24.155 18.4293C23.4909 17.1011 22.1341 16.2631 20.6498 16.2631H19.202V15.3817H27.7173C29.9432 15.3817 31.9789 16.6393 32.9744 18.6316L39.3833 31.4493C36.2977 31.8988 33.1483 31.5688 30.2229 30.4878L30.174 30.4701L24.1536 18.4306L24.155 18.4293Z',
];

// The stylized large twin-chevron used as the bottom-left decorative bleed
// (Figma node 199731:1878). Distinct artwork from the Hawke mark.
const DECOR_PATHS = [
  'M414.67 359.782C432.752 395.946 469.693 418.762 510.11 418.762H549.528V442.76H317.677C257.07 442.76 201.64 408.519 174.536 354.272L0 5.31231C84.0137 -6.92736 169.765 2.05826 249.416 31.4926L250.747 31.9734L414.67 359.782Z',
  'M657.688 501.778C639.606 465.614 602.665 442.799 562.248 442.799H522.83V418.8H754.681C815.288 418.8 870.717 453.041 897.822 507.288L1072.32 856.285C988.307 868.525 902.555 859.539 822.905 830.105L821.574 829.624L657.651 501.815L657.688 501.778Z',
];

function HawkeMark({ width, height, fill = '#FF3500' }: { width: number; height: number; fill?: string }) {
  return (
    <svg width={width} height={height} viewBox="0 0 39.3846 31.6435" fill="none" xmlns="http://www.w3.org/2000/svg">
      {HAWKE_MARK_PATHS.map((d, i) => (
        <path key={i} d={d} fill={fill} />
      ))}
    </svg>
  );
}

function DecorChevron({ width, height, fill = '#FF3500' }: { width: number; height: number; fill?: string }) {
  return (
    <svg width={width} height={height} viewBox="0 0 1072.32 861.598" fill="none" xmlns="http://www.w3.org/2000/svg">
      {DECOR_PATHS.map((d, i) => (
        <path key={i} d={d} fill={fill} />
      ))}
    </svg>
  );
}

function Donut({ diameter, score, label, scoreFontSize, labelGap }: {
  diameter: number; score: number; label: string; scoreFontSize: number; labelGap: number;
}) {
  const stroke = 7;
  const r = (diameter - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = (Math.max(0, Math.min(100, score)) / 100) * c;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: labelGap }}>
      <div style={{ display: 'flex', position: 'relative', width: diameter, height: diameter, alignItems: 'center', justifyContent: 'center' }}>
        <svg width={diameter} height={diameter} style={{ position: 'absolute', top: 0, left: 0 }}>
          <circle cx={diameter / 2} cy={diameter / 2} r={r} stroke="#EDEDED" strokeWidth={stroke} fill="none" />
          {dash > 0 && (
            <circle
              cx={diameter / 2}
              cy={diameter / 2}
              r={r}
              stroke="#FF3500"
              strokeWidth={stroke}
              fill="none"
              strokeDasharray={`${dash} ${c - dash}`}
              transform={`rotate(-90 ${diameter / 2} ${diameter / 2})`}
            />
          )}
        </svg>
        <div style={{ display: 'flex', fontFamily: 'Sansation', fontWeight: 700, fontSize: scoreFontSize, color: '#171717', letterSpacing: -(scoreFontSize * 0.015) }}>
          {score}
        </div>
      </div>
      <div style={{ display: 'flex', fontFamily: 'Sansation', fontWeight: 400, fontSize: 30, color: '#171717', letterSpacing: -0.45 }}>
        {label}
      </div>
    </div>
  );
}

function fitDomainFontSize(domain: string): number {
  // Figma reference is 70px at ~13-char domain ("vakıfbank.com"). Step down for longer.
  if (domain.length <= 14) return 70;
  if (domain.length <= 18) return 60;
  if (domain.length <= 24) return 50;
  return 42;
}

export default async function OgImage({ params }: { params: Promise<{ host: string; ts: string }> }) {
  const { host, ts } = await params;
  const report = await loadReport(host, ts);

  const [sansationReg, sansationBold] = await Promise.all([
    readFile(join(process.cwd(), 'public/fonts/Sansation-Regular.ttf')),
    readFile(join(process.cwd(), 'public/fonts/Sansation-Bold.ttf')),
  ]);
  const fonts = [
    { name: 'Sansation', data: sansationReg, weight: 400 as const, style: 'normal' as const },
    { name: 'Sansation', data: sansationBold, weight: 700 as const, style: 'normal' as const },
  ];

  if (!report) {
    return new ImageResponse(
      (
        <div style={{
          display: 'flex', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center',
          background: '#FAFAFA', fontFamily: 'Sansation', fontSize: 48, color: '#171717',
        }}>
          Report not found
        </div>
      ),
      { ...size, fonts },
    );
  }

  const domain = cleanUrl(report.url);
  const overall = report.overall.general_score;
  const uxScore = avg(UX_DIMS.map((k) => report.dimensions[k].score));
  const uiScore = avg(UI_DIMS.map((k) => report.dimensions[k].score));
  const domainFontSize = fitDomainFontSize(domain);

  return new ImageResponse(
    (
      <div style={{
        display: 'flex',
        width: '100%',
        height: '100%',
        position: 'relative',
        // Figma's gradient stop is the design system's --color-brand-lighter
        // (#FFF0EB, a warm tint of #FF3500). The Figma-exported code used a
        // cold-blue fallback (#EBF1FF) because that's the variable's default
        // in untokenized contexts — don't ship that.
        background: 'linear-gradient(270deg, #F9F9F9 39.667%, #FFF0EB 100%)',
        fontFamily: 'Sansation',
      }}>
        {/* Decorative giant chevron — bleeds off bottom-left.
            Figma anchored it at top: calc(50% + 156.8px) with translateY(-50%) of 861.598
            height → final visual top ≈ 41. Single transform precomputed here. */}
        <div style={{ display: 'flex', position: 'absolute', left: -499, top: 41, width: 1072, height: 861 }}>
          <DecorChevron width={1072} height={861} />
        </div>

        {/* Logo top-left */}
        <div style={{ display: 'flex', position: 'absolute', left: 87, top: 78, alignItems: 'center', gap: 16 }}>
          <HawkeMark width={84} height={67} />
          <div style={{ display: 'flex', fontFamily: 'Sansation', fontWeight: 400, fontSize: 68, color: '#171717', letterSpacing: -0.4, lineHeight: 1 }}>
            Hawke
          </div>
        </div>

        {/* Headline */}
        <div style={{ display: 'flex', flexDirection: 'column', position: 'absolute', left: 87, top: 238, gap: 4 }}>
          <div style={{ display: 'flex', fontFamily: 'Sansation', fontWeight: 700, fontSize: 37, color: '#FF3500', letterSpacing: -0.555, lineHeight: 1 }}>
            Overall Analysis of
          </div>
          <div style={{ display: 'flex', fontFamily: 'Sansation', fontWeight: 700, fontSize: domainFontSize, color: '#171717', letterSpacing: -(domainFontSize * 0.015), lineHeight: 0.95 }}>
            {domain}
          </div>
        </div>

        {/* Donut cluster (right). Figma top: calc(50% + 24px) with translateY(-50%) of 440
            height → final visual top: 315 + 24 - 220 = 119. */}
        <div style={{ display: 'flex', position: 'absolute', left: 707, top: 119, width: 390, height: 440 }}>
          <div style={{ display: 'flex', position: 'absolute', left: 0, top: 82 }}>
            <Donut diameter={228} score={overall} label="Overall" scoreFontSize={60} labelGap={15} />
          </div>
          <div style={{ display: 'flex', position: 'absolute', left: 234, top: 0 }}>
            <Donut diameter={156} score={uiScore} label="UI" scoreFontSize={40} labelGap={21} />
          </div>
          <div style={{ display: 'flex', position: 'absolute', left: 234, top: 237 }}>
            <Donut diameter={156} score={uxScore} label="UX" scoreFontSize={40} labelGap={21} />
          </div>
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
