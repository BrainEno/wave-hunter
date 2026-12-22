/** Small presentational badges and the synthetic-demo notice. */

import type {
  CatalogProvenance,
  OpportunityStatus,
  VerificationStatus,
} from '../domain/opportunity';
import { formatStatus, formatVerification } from './format';

const STATUS_CLASS: Record<OpportunityStatus, string> = {
  open: 'badge badge--open',
  closed: 'badge badge--closed',
  paused: 'badge badge--paused',
  unknown: 'badge badge--unknown',
};

export function StatusBadge({ status }: { status: OpportunityStatus }): React.ReactElement {
  return <span className={STATUS_CLASS[status]}>{formatStatus(status)}</span>;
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
  return (
    <span className={VERIFICATION_CLASS[verification]}>{formatVerification(verification)}</span>
  );
}

export function ProvenanceBadge({ kind }: { kind: CatalogProvenance['kind'] }): React.ReactElement {
  return (
    <span className={kind === 'verified_live' ? 'badge badge--verified' : 'badge badge--review'}>
      {kind === 'verified_live' ? 'Real publisher' : 'Synthetic fixture'}
    </span>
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
  return (
    <div className="demo-banner" role="status" data-testid="real-catalog-banner">
      <strong>{counts.total} Real Publisher Opportunities</strong>
      <p data-testid="real-catalog-status-counts">
        Verification status: {counts.verified} verified · {counts.needsReview} needs review ·{' '}
        {counts.stale} stale · {counts.disputed} disputed
      </p>
      <p>{note}</p>
    </div>
  );
}

/** Prominent notice that the catalog is synthetic demo data. */
export function DemoBanner({ note }: { note: string }): React.ReactElement {
  return (
    <div className="demo-banner" role="status" data-testid="synthetic-demo-banner">
      <strong>Synthetic Demo Data</strong>
      <p>{note}</p>
    </div>
  );
}
