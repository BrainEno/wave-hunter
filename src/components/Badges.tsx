/** Small presentational badges and the synthetic-demo notice. */

import type { OpportunityStatus, VerificationStatus } from '../domain/opportunity';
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

/** Prominent notice that the catalog is synthetic demo data. */
export function DemoBanner({ note }: { note: string }): React.ReactElement {
  return (
    <div className="demo-banner" role="status">
      <strong>Synthetic Demo Data</strong>
      <p>{note}</p>
    </div>
  );
}
