import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EditorialGlossaryList, LITERARY_GLOSSARY } from './EditorialGlossaryList';
import { PrintMonographHeader } from './PrintMonographHeader';

describe('EditorialGlossaryList & PrintMonographHeader', () => {
  it('contains bilingual definitions and editorial tips for all glossary entries', () => {
    expect(LITERARY_GLOSSARY.length).toBeGreaterThanOrEqual(8);
    for (const entry of LITERARY_GLOSSARY) {
      expect(entry.termEn.length).toBeGreaterThan(3);
      expect(entry.termZh.length).toBeGreaterThan(2);
      expect(entry.definitionEn.length).toBeGreaterThan(20);
      expect(entry.definitionZh.length).toBeGreaterThan(10);
      expect(entry.practicalTipEn.length).toBeGreaterThan(15);
      expect(entry.practicalTipZh.length).toBeGreaterThan(10);
    }
  });

  it('renders EditorialGlossaryList in both EN and ZH-CN and filters by category', () => {
    const htmlEn = renderToStaticMarkup(<EditorialGlossaryList locale="en" />);
    expect(htmlEn).toContain('First North American Serial Rights (FNASR)');
    expect(htmlEn).toContain('Editorial Note:');

    const htmlZh = renderToStaticMarkup(<EditorialGlossaryList locale="zh-CN" category="rights" />);
    expect(htmlZh).toContain('北美首次连载/发表权（FNASR）');
    expect(htmlZh).toContain('实务建议：');
    expect(htmlZh).not.toContain('glossary-item-blind-reading');
  });

  it('renders PrintMonographHeader with kicker, title, subtitle, and metadata', () => {
    const html = renderToStaticMarkup(
      <PrintMonographHeader
        kicker="ATELIER PRESS"
        title="Rights Comparison Matrix"
        subtitle="Verified against official guidelines"
        metadata={[
          { label: 'Locale', value: 'zh-CN' },
          { label: 'Records', value: '25' },
        ]}
      />,
    );
    expect(html).toContain('ATELIER PRESS');
    expect(html).toContain('Rights Comparison Matrix');
    expect(html).toContain('Verified against official guidelines');
    expect(html).toContain('zh-CN');
  });
});
