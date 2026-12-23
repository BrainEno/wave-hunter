/**
 * Atelier Press — Archival Status Ribbon Indicator.
 */

import type { OpportunityStatus } from '../../domain/opportunity';

export function StatusRibbon({
  status,
  label,
}: {
  readonly status: OpportunityStatus;
  readonly label: string;
}): React.ReactElement {
  return (
    <span className={`ds-status-ribbon ds-status-ribbon--${status}`}>
      <span className="ds-status-ribbon__dot" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
