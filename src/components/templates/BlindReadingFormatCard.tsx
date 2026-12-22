/**
 * In-memory Blind-Reading Identity Leak Detector, Shunn Format Checklist,
 * and Top Ranked Fit Markets card for the Pre-Flight panel.
 *
 * PRIVACY INVARIANT: Excerpts pasted here stay strictly in React memory.
 */

import { useMemo, useState } from 'react';
import { buildMarketDigest, exportMarketDigestMarkdown } from '../../discovery/marketDigest';
import { rankCatalogMarketsForWork } from '../../discovery/marketScore';
import type { Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import { runManuscriptFormatCheck, SHUNN_MANUSCRIPT_CHECKLIST } from '../../templates/formatChecks';
import type { TrackedWork } from '../../tracker/types';

interface BlindReadingFormatCardProps {
  readonly work: TrackedWork;
  readonly opportunities: readonly Opportunity[];
}

export function BlindReadingFormatCard({
  work,
  opportunities,
}: BlindReadingFormatCardProps): React.ReactElement {
  const { locale } = useI18n();
  const isZh = locale === 'zh-CN';
  const [authorName, setAuthorName] = useState('');
  const [authorEmail, setAuthorEmail] = useState('');
  const [blindRequired, setBlindRequired] = useState(true);
  const [excerpt, setExcerpt] = useState('');

  const formatReport = useMemo(
    () =>
      excerpt.trim().length > 0
        ? runManuscriptFormatCheck({
            ...(authorName.trim().length > 0 ? { authorName: authorName.trim() } : {}),
            ...(authorEmail.trim().length > 0 ? { authorEmail: authorEmail.trim() } : {}),
            blindReadingRequired: blindRequired,
            manuscriptExcerpt: excerpt,
          })
        : null,
    [authorName, authorEmail, blindRequired, excerpt],
  );

  const topMarkets = useMemo(
    () =>
      rankCatalogMarketsForWork(work, opportunities, { preferFeeFree: true })
        .filter((m) => !m.hasHardBlock)
        .slice(0, 5),
    [work, opportunities],
  );

  return (
    <>
      <section className="subpanel" data-testid="blind-reading-format-card">
        <div className="subpanel__head">
          <h3>
            {isZh
              ? '匿名审稿泄密检测与 Shunn 标准格式检查（纯内存）'
              : 'Blind-Reading Leak & Shunn Format Check (In-Memory Only)'}
          </h3>
          <span className="privacy-pill">
            {isZh ? '绝不保存 · 绝不上传' : 'Never saved · Never transmitted'}
          </span>
        </div>

        <div className="form-grid">
          <label className="field">
            <span className="field__label">
              {isZh ? '需要排查的作者姓名' : 'Author name to scrub'}
            </span>
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.currentTarget.value)}
              placeholder="e.g. Lin Wei"
              data-testid="blind-author-name"
            />
          </label>
          <label className="field">
            <span className="field__label">{isZh ? '需要排查的联系邮箱' : 'Email to scrub'}</span>
            <input
              type="text"
              value={authorEmail}
              onChange={(e) => setAuthorEmail(e.currentTarget.value)}
              placeholder="e.g. writer@example.com"
              data-testid="blind-author-email"
            />
          </label>
          <label className="field field--checkbox">
            <input
              type="checkbox"
              checked={blindRequired}
              onChange={(e) => setBlindRequired(e.currentTarget.checked)}
              data-testid="blind-required-toggle"
            />
            <span>{isZh ? '启用匿名审稿严格排查' : 'Enforce blind-reading identity scrub'}</span>
          </label>
        </div>

        <label className="field">
          <span className="field__label">
            {isZh
              ? '粘贴稿件首页或片段（仅在浏览器内存中检查）'
              : 'Paste manuscript header/excerpt (checked strictly in browser memory)'}
          </span>
          <textarea
            rows={4}
            value={excerpt}
            onChange={(e) => setExcerpt(e.currentTarget.value)}
            placeholder={
              isZh
                ? '在此粘贴首页页眉或正文片段，检查是否残留姓名、邮箱、双空格或引号混用…'
                : 'Paste page 1 header or excerpt to verify zero name/email leaks and Shunn typography…'
            }
            data-testid="blind-excerpt-input"
          />
        </label>

        {formatReport && (
          <div className="preflight-report" data-testid="blind-format-results">
            <div className="preflight-report__banner">
              <span
                className={
                  formatReport.blindReadingSafe ? 'badge badge--open' : 'badge badge--closed'
                }
                data-testid="blind-safe-badge"
              >
                {formatReport.blindReadingSafe
                  ? isZh
                    ? '匿名审稿检查通过'
                    : 'BLIND-READING SAFE'
                  : isZh
                    ? `检测到 ${formatReport.blockingCount} 处身份泄密`
                    : `${formatReport.blockingCount} IDENTITY LEAK(S)`}
              </span>
              <span className="muted">
                {isZh
                  ? `Shunn 首页约略词数标注：about ${formatReport.shunnRoundedWordCount.toLocaleString()} words`
                  : `Shunn rounded word count header: about ${formatReport.shunnRoundedWordCount.toLocaleString()} words`}
              </span>
            </div>

            {formatReport.issues.length > 0 && (
              <ul className="preflight-list">
                {formatReport.issues.map((issue) => (
                  <li key={issue.id} className="preflight-item">
                    <div className="preflight-item__head">
                      <span
                        className={
                          issue.severity === 'block'
                            ? 'badge badge--closed'
                            : issue.severity === 'warn'
                              ? 'badge badge--unknown'
                              : 'badge badge--review'
                        }
                      >
                        {issue.severity.toUpperCase()}
                      </span>
                      <strong>{isZh ? issue.titleZh : issue.titleEn}</strong>
                    </div>
                    <p className="muted">{isZh ? issue.detailZh : issue.detailEn}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <details className="translator-glossary">
          <summary>
            <strong>
              {isZh
                ? '展开英美标准稿件格式（William Shunn）速查清单'
                : 'Standard Manuscript Format (William Shunn) Quick Reference'}
            </strong>
          </summary>
          <ul>
            {SHUNN_MANUSCRIPT_CHECKLIST.map((item) => (
              <li key={item.id}>
                <strong>{isZh ? item.ruleZh : item.ruleEn}</strong> —{' '}
                <span className="muted">{isZh ? item.rationaleZh : item.rationaleEn}</span>
              </li>
            ))}
          </ul>
        </details>
      </section>

      <section className="subpanel" data-testid="top-fit-markets-card">
        <div className="subpanel__head">
          <h3>
            {isZh
              ? `《${work.title}》综合适配度 Top 5 推荐刊物（7 维可解释评分）`
              : `Top 5 Ranked Markets for "${work.title}" (7-Factor Explainable Score)`}
          </h3>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => {
              const digest = buildMarketDigest(work, opportunities, new Date().toISOString(), {
                preferFeeFree: true,
              });
              const md = exportMarketDigestMarkdown(digest, locale);
              const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'wavehunter-market-digest.md';
              a.click();
              URL.revokeObjectURL(url);
            }}
            data-testid="export-market-digest-btn"
          >
            {isZh ? '导出定制机会简报 (MD)' : 'Download Market Digest (MD)'}
          </button>
        </div>
        {topMarkets.length === 0 ? (
          <p className="muted">
            {isZh
              ? '当前目录下暂无无硬性阻断的高适配刊物。'
              : 'No unblocked matching markets found in the active catalog.'}
          </p>
        ) : (
          <ul className="compact-list" data-testid="top-fit-markets-list">
            {topMarkets.map((m) => (
              <li key={m.opportunityId}>
                <strong>{m.publisher}</strong> — {m.title}{' '}
                <span className="badge badge--open">
                  {m.totalScore}/{m.maxScore}
                </span>
                <div className="muted">
                  {m.factors
                    .slice(0, 4)
                    .map((f) => `${isZh ? f.labelZh : f.labelEn}: ${f.points}/${f.maxPoints}`)
                    .join(' · ')}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
