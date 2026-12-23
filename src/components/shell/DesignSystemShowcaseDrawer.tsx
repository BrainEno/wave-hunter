/**
 * Atelier Press — Living Design System Showcase & Live WCAG Contrast Auditor Drawer.
 *
 * Lets users and reviewers inspect the active theme's real-time WCAG 2.1 contrast
 * ratios, switch surfaces (Paper / Ink / Sepia), adjust density & motion, and
 * preview the bilingual editorial type scale, primitives, and bespoke icon set.
 */

import { useCallback, useMemo, useState } from 'react';
import { Icon } from '../../design-system/icons/Icon';
import { EditorialGlossaryList } from '../../design-system/patterns/EditorialGlossaryList';
import { Badge } from '../../design-system/primitives/Badge';
import { Button } from '../../design-system/primitives/Button';
import { Callout } from '../../design-system/primitives/Callout';
import { Drawer } from '../../design-system/primitives/Drawer';
import { ProgressRing } from '../../design-system/primitives/ProgressRing';
import { useToast } from '../../design-system/primitives/Toast';
import { useTheme } from '../../design-system/theme/ThemeContext';
import {
  buildAtelierTokensPackage,
  exportThemeCssBlock,
  exportWcagAuditMarkdown,
} from '../../design-system/tokens/exportTokens';
import { ATELIER_THEMES, auditThemeContrast, THEME_IDS } from '../../design-system/tokens/themes';
import { TYPE_SCALE } from '../../design-system/tokens/typography';
import { useI18n } from '../../i18n/I18nContext';

export interface DesignSystemShowcaseDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function DesignSystemShowcaseDrawer({
  open,
  onClose,
}: DesignSystemShowcaseDrawerProps): React.ReactElement {
  const { locale, t } = useI18n();
  const { pushToast } = useToast();
  const { preferences, themeDefinition, setTheme, setDensity, setMotion, resetPreferences } =
    useTheme();
  const isZh = locale === 'zh-CN';
  const [exportPreview, setExportPreview] = useState<'none' | 'json' | 'css' | 'wcag'>('none');

  const contrastAudit = useMemo(() => auditThemeContrast(themeDefinition), [themeDefinition]);
  const allPassAa = useMemo(
    () => contrastAudit.every((pair) => pair.passesAaNormal),
    [contrastAudit],
  );

  const exportText = useMemo(() => {
    if (exportPreview === 'json') {
      return JSON.stringify(buildAtelierTokensPackage(new Date().toISOString()), null, 2);
    }
    if (exportPreview === 'css') {
      return exportThemeCssBlock(preferences.theme);
    }
    if (exportPreview === 'wcag') {
      return exportWcagAuditMarkdown(locale);
    }
    return '';
  }, [exportPreview, preferences.theme, locale]);

  const copyPayload = useCallback(
    async (kind: 'json' | 'css' | 'wcag') => {
      const text =
        kind === 'json'
          ? JSON.stringify(buildAtelierTokensPackage(new Date().toISOString()), null, 2)
          : kind === 'css'
            ? exportThemeCssBlock(preferences.theme)
            : exportWcagAuditMarkdown(locale);
      setExportPreview(kind);
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard !== undefined) {
          await navigator.clipboard.writeText(text);
        }
        const label =
          kind === 'json'
            ? 'wavehunter-atelier-tokens/v1 (W3C DTCG JSON)'
            : kind === 'css'
              ? `CSS custom properties (${preferences.theme})`
              : 'WCAG 2.1 Contrast Audit Markdown';
        pushToast(isZh ? `已复制设计令牌：${label}` : `Copied design tokens: ${label}`, 'ok');
      } catch {
        pushToast(isZh ? '已在下方展开预览' : 'Preview ready below', 'info');
      }
    },
    [preferences.theme, locale, isZh, pushToast],
  );

  const downloadFile = useCallback(
    (filename: string, content: string, mimeType: string) => {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(url);
      pushToast(isZh ? `已导出文件：${filename}` : `Exported file: ${filename}`, 'ok');
    },
    [isZh, pushToast],
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      eyebrow={t('ds.drawerEyebrow')}
      title={t('ds.drawerTitle')}
      testId="design-system-drawer"
    >
      <div className="ds-showcase">
        <section className="ds-showcase__section">
          <h3>{t('ds.sectionThemes')}</h3>
          <div className="ds-theme-grid">
            {THEME_IDS.map((id) => {
              const def = ATELIER_THEMES[id];
              const isSelected = preferences.theme === id;
              return (
                <button
                  key={id}
                  type="button"
                  className={`ds-theme-card ${isSelected ? 'ds-theme-card--active' : ''}`}
                  onClick={() => setTheme(id)}
                  data-testid={`ds-drawer-theme-${id}`}
                >
                  <div className="ds-theme-card__swatches">
                    {def.swatchPreview.map((hex, idx) => (
                      <span
                        key={`${id}-${idx}`}
                        className="ds-theme-card__swatch"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </div>
                  <strong>{isZh ? def.nameZh : def.nameEn}</strong>
                  <p>{isZh ? def.taglineZh : def.taglineEn}</p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="ds-showcase__section">
          <h3>{t('ds.sectionDensity')}</h3>
          <div className="ds-showcase__controls">
            <div className="studio-segmented" role="group" aria-label={t('studio.densityLabel')}>
              <button
                type="button"
                className={`studio-segmented__btn ${preferences.density === 'comfortable' ? 'studio-segmented__btn--active' : ''}`}
                onClick={() => setDensity('comfortable')}
              >
                {t('studio.densityComfortable')}
              </button>
              <button
                type="button"
                className={`studio-segmented__btn ${preferences.density === 'compact' ? 'studio-segmented__btn--active' : ''}`}
                onClick={() => setDensity('compact')}
              >
                {t('studio.densityCompact')}
              </button>
            </div>

            <div className="studio-segmented" role="group" aria-label="Motion">
              <button
                type="button"
                className={`studio-segmented__btn ${preferences.motion === 'system' ? 'studio-segmented__btn--active' : ''}`}
                onClick={() => setMotion('system')}
              >
                {t('ds.motionSystem')}
              </button>
              <button
                type="button"
                className={`studio-segmented__btn ${preferences.motion === 'reduced' ? 'studio-segmented__btn--active' : ''}`}
                onClick={() => setMotion('reduced')}
              >
                {t('ds.motionReduced')}
              </button>
            </div>

            <Button variant="ghost" size="sm" onClick={resetPreferences}>
              {t('ds.resetPrefs')}
            </Button>
          </div>
        </section>

        <section className="ds-showcase__section">
          <h3>{t('ds.sectionContrast')}</h3>
          <Callout tone={allPassAa ? 'ok' : 'warn'} testId="ds-contrast-status">
            {t('ds.contrastPassAll')} ({contrastAudit.length}/{contrastAudit.length})
          </Callout>

          <div className="table-scroll">
            <table className="data-table ds-contrast-table" data-testid="ds-contrast-table">
              <thead>
                <tr>
                  <th>{isZh ? '语义配色对' : 'Token Pair'}</th>
                  <th>{isZh ? '色值' : 'Hex'}</th>
                  <th>{isZh ? '对比度' : 'Ratio'}</th>
                  <th>WCAG</th>
                </tr>
              </thead>
              <tbody>
                {contrastAudit.map((pair) => (
                  <tr key={pair.id}>
                    <td>{pair.label}</td>
                    <td>
                      <span
                        className="ds-contrast-chip"
                        style={{ color: pair.foreground, backgroundColor: pair.background }}
                      >
                        Aa
                      </span>{' '}
                      <code>{pair.foreground}</code>
                    </td>
                    <td>
                      <strong>{pair.ratio.toFixed(2)}:1</strong>
                    </td>
                    <td>
                      <Badge tone={pair.passesAaaNormal ? 'ok' : 'info'} stamp>
                        {pair.passesAaaNormal ? 'AAA' : 'AA'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="ds-showcase__section">
          <h3>{t('ds.sectionTypography')}</h3>
          <div className="ds-type-specimen">
            {TYPE_SCALE.map((step) => (
              <div key={step.id} className="ds-type-specimen__row">
                <div className="ds-type-specimen__meta">
                  <strong>{isZh ? step.labelZh : step.labelEn}</strong>
                  <code>
                    {step.fontFamily} · {step.sizeRem} · {step.weight}
                  </code>
                </div>
                <p className="ds-type-specimen__desc">{isZh ? step.usageZh : step.usageEn}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="ds-showcase__section">
          <h3>{t('ds.sectionPrimitives')}</h3>
          <div className="ds-primitives-preview">
            <Badge tone="vermilion" icon="seal" stamp>
              ATELIER PRESS
            </Badge>
            <Badge tone="ok" icon="verified">
              VERIFIED
            </Badge>
            <Badge tone="brass" icon="scales">
              FNASR
            </Badge>
            <Badge tone="warn" icon="clock">
              CLOSING SOON
            </Badge>
            <ProgressRing value={92} size={46} tone="ok" label="Sample readiness" />
            <span className="ds-icon-cluster">
              <Icon name="compass" size={16} />
              <Icon name="feather" size={16} />
              <Icon name="scales" size={16} />
              <Icon name="shield-audit" size={16} />
              <Icon name="translate" size={16} />
            </span>
          </div>
        </section>

        <section className="ds-showcase__section" data-testid="ds-token-export-section">
          <h3>{isZh ? '设计令牌导出与审计报告' : 'Design Token & Audit Export'}</h3>
          <div className="ds-showcase__controls">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void copyPayload('json')}
              data-testid="ds-export-json-btn"
            >
              {isZh ? '复制 DTCG JSON' : 'Copy DTCG JSON'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void copyPayload('css')}
              data-testid="ds-export-css-btn"
            >
              {isZh ? '复制 CSS 变量' : 'Copy CSS Vars'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void copyPayload('wcag')}
              data-testid="ds-export-wcag-btn"
            >
              {isZh ? '复制 WCAG 报告' : 'Copy WCAG Audit'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                downloadFile(
                  'atelier-press-tokens.json',
                  JSON.stringify(buildAtelierTokensPackage(new Date().toISOString()), null, 2),
                  'application/json;charset=utf-8',
                )
              }
              data-testid="ds-download-json-btn"
            >
              {isZh ? '下载 JSON' : 'Download JSON'}
            </Button>
          </div>
          {exportPreview !== 'none' && (
            <pre className="ds-export-preview" data-testid="ds-export-preview">
              <code>{exportText.slice(0, 1400)}</code>
            </pre>
          )}
        </section>

        <section className="ds-showcase__section" data-testid="ds-glossary-section">
          <h3>{isZh ? '双语文学出版术语表' : 'Bilingual Literary Publishing Glossary'}</h3>
          <EditorialGlossaryList locale={locale} />
        </section>
      </div>
    </Drawer>
  );
}
