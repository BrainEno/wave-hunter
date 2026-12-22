/** Small presentational badges and catalog provenance banners. */

import type {
  CatalogProvenance,
  OpportunityStatus,
  VerificationStatus,
} from '../domain/opportunity';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationSourceKind } from '../i18n/types';
import { formatStatus, formatVerification } from './format';

const STATUS_CLASS: Record<OpportunityStatus, string> = {
  open: 'badge badge--open',
  closed: 'badge badge--closed',
  paused: 'badge badge--paused',
  unknown: 'badge badge--unknown',
};

export function StatusBadge({ status }: { status: OpportunityStatus }): React.ReactElement {
  const { locale } = useI18n();
  return <span className={STATUS_CLASS[status]}>{formatStatus(status, locale)}</span>;
}

const VERIFICATION_CLASS: Record<VerificationStatus, string> = {
  verified: 'badge badge--verified',
  needs_review: 'badge badge--review',
  stale: 'badge badge--stale',
  disputed: 'badge badge--disputed',
};

export function VerificationBadge({
  verification,
}: {
  verification: VerificationStatus;
}): React.ReactElement {
  const { locale } = useI18n();
  return (
    <span className={VERIFICATION_CLASS[verification]}>
      {formatVerification(verification, locale)}
    </span>
  );
}

export function ProvenanceBadge({ kind }: { kind: CatalogProvenance['kind'] }): React.ReactElement {
  const { t } = useI18n();
  return (
    <span className={kind === 'verified_live' ? 'badge badge--verified' : 'badge badge--review'}>
      {kind === 'verified_live' ? t('badge.realPublisher') : t('badge.syntheticFixture')}
    </span>
  );
}

export function TranslationSourceBadge({
  sourceKind,
  isStale,
}: {
  sourceKind: TranslationSourceKind;
  isStale?: boolean;
}): React.ReactElement | null {
  const { locale, t } = useI18n();
  if (locale === 'en' && sourceKind === 'original_en') {
    return null;
  }
  return (
    <>
      <span
        className={`badge ${sourceKind === 'user_agent' ? 'badge--verified' : 'badge--review'}`}
        data-testid="translation-source-badge"
      >
        {sourceKind === 'user_agent'
          ? t('badge.agentTranslation')
          : sourceKind === 'curated_builtin'
            ? t('badge.curatedTranslation')
            : t('badge.originalEn')}
      </span>
      {isStale === true && (
        <span className="badge badge--stale" data-testid="translation-stale-badge">
          {t('badge.staleTranslation')}
        </span>
      )}
    </>
  );
}

export interface VerificationCounts {
  readonly total: number;
  readonly verified: number;
  readonly needsReview: number;
  readonly stale: number;
  readonly disputed: number;
}

/** Prominent notice for the curated real-publisher catalog with explicit verification breakdown. */
export function RealCatalogBanner({
  counts,
  note,
}: {
  counts: VerificationCounts;
  note: string;
}): React.ReactElement {
  const { locale, t } = useI18n();
  return (
    <div className="demo-banner" role="status" data-testid="real-catalog-banner">
      <strong>
        {locale === 'zh-CN'
          ? `${counts.total} ${t('catalog.realBannerTitle')}`
          : `${counts.total} ${t('catalog.realBannerTitle')}`}
      </strong>
      <p data-testid="real-catalog-status-counts">
        {t('catalog.realBannerBreakdown')} {counts.verified} {t('catalog.verified')} ·{' '}
        {counts.needsReview} {t('catalog.needsReview')} · {counts.stale} {t('catalog.stale')} ·{' '}
        {counts.disputed} {t('catalog.disputed')}
      </p>
      <p>{locale === 'zh-CN' ? t('catalog.realProvenanceNote') : note}</p>
    </div>
  );
}

/** Prominent notice that the catalog is synthetic demo data. */
export function DemoBanner({ note }: { note: string }): React.ReactElement {
  const { locale, t } = useI18n();
  return (
    <div className="demo-banner" role="status" data-testid="synthetic-demo-banner">
      <strong>{t('catalog.demoBannerTitle')}</strong>
      <p>{locale === 'zh-CN' ? t('catalog.demoProvenanceNote') : note}</p>
    </div>
  );
}
