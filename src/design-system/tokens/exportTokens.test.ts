import { describe, expect, it } from 'vitest';
import {
  buildAtelierTokensPackage,
  DESIGN_TOKENS_SCHEMA,
  exportThemeCssBlock,
  exportWcagAuditMarkdown,
} from './exportTokens';

describe('Atelier Press Token Exporters & WCAG Audit Markdown', () => {
  it('exports W3C-style DTCG tokens for all three themes', () => {
    const pkg = buildAtelierTokensPackage('2026-12-23T03:00:00Z');
    expect(pkg.schema).toBe(DESIGN_TOKENS_SCHEMA);
    expect(pkg.themes.paper['bg']?.$value).toBe('#FAF7F2');
    expect(pkg.themes.ink['bg']?.$value).toBe('#111215');
    expect(pkg.themes.sepia['bg']?.$value).toBe('#F2E8D5');
    expect(pkg.typography.scale.length).toBeGreaterThanOrEqual(6);
  });

  it('generates standalone CSS blocks and bilingual WCAG audit tables with zero FAIL rows', () => {
    const css = exportThemeCssBlock('ink');
    expect(css).toContain(":root[data-theme='ink']");
    expect(css).toContain('--accent:');

    const mdEn = exportWcagAuditMarkdown('en');
    expect(mdEn).toContain('Atelier Paper');
    expect(mdEn).toContain('Nocturne Ink');
    expect(mdEn).toContain('Archival Sepia');
    expect(mdEn).not.toContain('| FAIL |');

    const mdZh = exportWcagAuditMarkdown('zh-CN');
    expect(mdZh).toContain('印社棉纸');
    expect(mdZh).toContain('夜灯松烟');
    expect(mdZh).toContain('古籍清样');
    expect(mdZh).not.toContain('| FAIL |');
  });
});
