/**
 * 100% offline pasted rights/contract clause risk scanner card.
 */

import { useMemo, useState } from 'react';
import { useI18n } from '../../i18n/I18nContext';
import { scanPastedRightsClauses } from '../../rights/clauseMatcher';

export function ClauseScannerCard(): React.ReactElement {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh-CN';
  const [clauseText, setClauseText] = useState('');

  const result = useMemo(
    () => (clauseText.trim().length > 0 ? scanPastedRightsClauses(clauseText) : null),
    [clauseText],
  );

  return (
    <section className="subpanel" data-testid="rights-clause-scanner">
      <h3>{t('rights.scannerHeading')}</h3>
      <p className="muted">{t('rights.scannerHint')}</p>

      <textarea
        rows={5}
        value={clauseText}
        onChange={(e) => setClauseText(e.currentTarget.value)}
        placeholder={t('rights.scannerPlaceholder')}
        data-testid="rights-clause-input"
      />

      <div className="panel__actions">
        <button
          type="button"
          className="btn btn--ghost"
          onClick={() => setClauseText('')}
          disabled={clauseText.length === 0}
          data-testid="rights-clause-clear"
        >
          {t('rights.scannerClear')}
        </button>
      </div>

      {result === null ? (
        <p className="muted" data-testid="rights-scanner-empty">
          {t('rights.scannerEmpty')}
        </p>
      ) : (
        <div className="scanner-results" data-testid="rights-scanner-results">
          <p className="scanner-summary">
            <strong>{isZh ? result.summaryZh : result.summaryEn}</strong>
          </p>

          <div className="flags-grid">
            <div className="flag-column flag-column--red">
              <h4>{t('rights.redFlags')}</h4>
              {result.redFlags.length === 0 ? (
                <p className="muted">{t('rights.noFlagsInGroup')}</p>
              ) : (
                <ul>
                  {result.redFlags.map((flag) => (
                    <li key={flag.dimensionId} data-testid={`rights-red-${flag.dimensionId}`}>
                      <strong>{isZh ? flag.labelZh : flag.labelEn}</strong> —{' '}
                      <code>{flag.matchedText}</code>
                      <p className="muted">{isZh ? flag.explanationZh : flag.explanationEn}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flag-column flag-column--yellow">
              <h4>{t('rights.yellowFlags')}</h4>
              {result.cautions.length === 0 ? (
                <p className="muted">{t('rights.noFlagsInGroup')}</p>
              ) : (
                <ul>
                  {result.cautions.map((flag) => (
                    <li key={flag.dimensionId} data-testid={`rights-yellow-${flag.dimensionId}`}>
                      <strong>{isZh ? flag.labelZh : flag.labelEn}</strong> —{' '}
                      <code>{flag.matchedText}</code>
                      <p className="muted">{isZh ? flag.explanationZh : flag.explanationEn}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="flag-column flag-column--green">
              <h4>{t('rights.greenFlags')}</h4>
              {result.friendlySignals.length === 0 ? (
                <p className="muted">{t('rights.noFlagsInGroup')}</p>
              ) : (
                <ul>
                  {result.friendlySignals.map((flag) => (
                    <li key={flag.dimensionId} data-testid={`rights-green-${flag.dimensionId}`}>
                      <strong>{isZh ? flag.labelZh : flag.labelEn}</strong> —{' '}
                      <code>{flag.matchedText}</code>
                      <p className="muted">{isZh ? flag.explanationZh : flag.explanationEn}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
