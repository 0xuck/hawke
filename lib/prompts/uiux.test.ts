import { describe, expect, it } from 'vitest';
import { buildUIUXUserText } from './uiux';
import type { CalibrationT } from '@/lib/schemas/report';
import type { DomBlockT } from '@/lib/schemas/dom-blocks';

const calibration: CalibrationT = {
  site_type: 'saas landing',
  target_audience: 'devs',
  conversion_goal: 'trial',
  expected_patterns: [],
  expected_sections: ['Hero'],
  confidence_score: 0.9,
};

const blocks: DomBlockT[] = [
  { index: 0, tag: 'header', id: 'top', className: 'nav bar', role: '', snippet: 'Logo', text: 'Logo', top: 0, bottom: 0.1 },
  { index: 1, tag: 'section', id: '', className: '', role: '', snippet: 'Hero copy', text: 'Hero copy', top: 0.1, bottom: 0.5 },
];

describe('buildUIUXUserText', () => {
  it('omits the block list when no blocks are given', () => {
    const out = buildUIUXUserText(calibration);
    expect(out).toContain('Calibration:');
    expect(out).not.toContain('Measured DOM blocks');
  });

  it('renders the numbered block list when blocks are present', () => {
    const out = buildUIUXUserText(calibration, blocks);
    expect(out).toContain('Measured DOM blocks');
    expect(out).toContain('0 | 0.000..0.100 | header#top.nav | "Logo"');
    expect(out).toContain('1 | 0.100..0.500 | section | "Hero copy"');
  });
});
