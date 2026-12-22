import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { BrandMark, EditorialRule, FolioColophon } from './BrandMark';
import { ALL_ICON_NAMES, Icon } from './Icon';

describe('Atelier Press Bespoke SVG Iconography & Brand Marks', () => {
  it('renders every registered icon cleanly as inline SVG', () => {
    expect(ALL_ICON_NAMES.length).toBeGreaterThanOrEqual(30);
    for (const name of ALL_ICON_NAMES) {
      const html = renderToStaticMarkup(<Icon name={name} size={18} />);
      expect(html).toContain('<svg');
      expect(html).toContain('viewBox="0 0 24 24"');
    }
  });

  it('renders BrandMark, EditorialRule, and FolioColophon with zero external URLs', () => {
    const brand = renderToStaticMarkup(<BrandMark size={40} />);
    expect(brand).toContain('class="brand-mark"');
    expect(brand).not.toContain('href=');
    expect(brand).not.toContain('https://');

    const rule = renderToStaticMarkup(<EditorialRule label="Colophon" />);
    expect(rule).toContain('Colophon');

    const colophon = renderToStaticMarkup(<FolioColophon />);
    expect(colophon).toContain('folio-colophon');
  });
});
