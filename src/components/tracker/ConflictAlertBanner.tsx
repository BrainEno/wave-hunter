/**
 * Live conflict & withdrawal obligation alert banner for the Submission Tracker.
 */

import { useI18n } from '../../i18n/I18nContext';
import type { TrackerConflict } from '../../tracker/types';

interface ConflictAlertBannerProps {
  readonly conflicts: readonly TrackerConflict[];
}

export function ConflictAlertBanner({ conflicts }: ConflictAlertBannerProps): React.ReactElement {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh-CN';

  return (
    <section className="subpanel" data-testid="tracker-conflicts-banner">
      <h3>{t('tracker.conflictsHeading')}</h3>
      {conflicts.length === 0 ? (
        <p className="status-ok" data-testid="tracker-no-conflicts">
          {t('tracker.noConflicts')}
        </p>
      ) : (
        <ul className="conflict-list" data-testid="tracker-conflict-list">
          {conflicts.map((conflict) => {
            const badgeClass =
              conflict.severity === 'blocking'
                ? 'badge badge--closed'
                : conflict.severity === 'warning'
                  ? 'badge badge--unknown'
                  : 'badge badge--review';
            return (
              <li
                key={conflict.id}
                className={`conflict-item conflict-item--${conflict.severity}`}
                data-testid={`tracker-conflict-${conflict.kind}`}
              >
                <div className="conflict-item__head">
                  <span className={badgeClass}>{conflict.severity.toUpperCase()}</span>
                  <strong>{conflict.workTitle}</strong>
                </div>
                <p>{isZh ? conflict.messageZh : conflict.messageEn}</p>
                <p className="muted">{isZh ? conflict.actionZh : conflict.actionEn}</p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
