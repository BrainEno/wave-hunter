/** Full opportunity detail view with explicit unknown/stale states. */

import type { CatalogProvenance, Opportunity } from '../domain/opportunity';
import {
  UNKNOWN_LABEL,
  formatAiPolicy,
  formatDeadline,
  formatFee,
  formatLastVerified,
  formatPreviouslyPublished,
  formatType,
  formatWordCount,
} from './format';
import { ProvenanceBadge, StatusBadge, VerificationBadge } from './Badges';

interface OpportunityDetailProps {
  readonly opportunity: Opportunity;
  readonly provenanceKind?: CatalogProvenance['kind'];
  readonly onClose: () => void;
  readonly onCheckEligibility?: (opportunityId: string) => void;
}

export function OpportunityDetail({
  opportunity,
  provenanceKind,
  onClose,
  onCheckEligibility,
}: OpportunityDetailProps): React.ReactElement {
  return (
    <section className="detail" aria-label={`Detail for ${opportunity.title}`}>
      <div className="detail__head">
        <div>
          <h2 className="detail__title">{opportunity.title}</h2>
          <p className="detail__subtitle">
            {opportunity.publisher} · {formatType(opportunity.opportunityType)}
          </p>
        </div>
        <div className="detail__actions">
          {onCheckEligibility !== undefined && (
            <button
              type="button"
              className="btn btn--small btn--primary"
              onClick={() => onCheckEligibility(opportunity.id)}
              data-testid="detail-check-eligibility"
            >
              Check eligibility
            </button>
          )}
          <button type="button" className="detail__close" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      <div className="detail__badges">
        {provenanceKind !== undefined && <ProvenanceBadge kind={provenanceKind} />}
        <StatusBadge status={opportunity.status} />
        <VerificationBadge verification={opportunity.verificationStatus} />
        <span className="detail__verified">
          Last verified: {formatLastVerified(opportunity.lastVerifiedAt)}
        </span>
      </div>

      <p className="detail__summary">{opportunity.submissionRequirementsSummary}</p>

      <dl className="detail__grid">
        <Field label="Deadline" value={formatDeadline(opportunity.deadline)} />
        <Field label="Word count" value={formatWordCount(opportunity.wordCount)} />
        <Field label="Submission fee" value={formatFee(opportunity.fee)} />
        <Field label="Simultaneous submissions" value={opportunity.simultaneousSubmissions} />
        <Field label="AI policy" value={formatAiPolicy(opportunity.aiPolicy)} />
        <Field
          label="Previously published"
          value={formatPreviouslyPublished(opportunity.previouslyPublished)}
        />
        <Field label="Languages" value={opportunity.languages.join(', ') || UNKNOWN_LABEL} />
        <Field label="Genres" value={opportunity.genres.join(', ') || UNKNOWN_LABEL} />
      </dl>

      <div className="detail__section">
        <h3>Rights summary</h3>
        <p>{opportunity.rightsSummary}</p>
      </div>

      {opportunity.aiPolicy.summary !== undefined && (
        <div className="detail__section">
          <h3>AI policy note</h3>
          <p>{opportunity.aiPolicy.summary}</p>
        </div>
      )}

      <div className="detail__section">
        <h3>Official source</h3>
        <p>
          <a href={opportunity.officialSubmissionUrl} target="_blank" rel="noreferrer noopener">
            {opportunity.officialSubmissionUrl}
          </a>
        </p>
      </div>

      <div className="detail__section">
        <h3>Source evidence</h3>
        {opportunity.evidence.length === 0 ? (
          <p className="detail__unknown">{UNKNOWN_LABEL} — no source evidence recorded.</p>
        ) : (
          <ul className="evidence">
            {opportunity.evidence.map((evidence) => (
              <li key={evidence.sourceId} className="evidence__item">
                <p className="evidence__url">
                  <a href={evidence.sourceUrl} target="_blank" rel="noreferrer noopener">
                    {evidence.sourceUrl}
                  </a>
                </p>
                {evidence.excerpt !== undefined && (
                  <blockquote className="rule-item__excerpt">{evidence.excerpt}</blockquote>
                )}
                <p className="evidence__meta">
                  Type: {evidence.sourceType} · Retrieved:{' '}
                  {formatLastVerified(evidence.retrievedAt)} · Method: {evidence.verificationMethod}
                </p>
                <p className="evidence__fields">
                  Fields supported: {evidence.claimFields.join(', ') || UNKNOWN_LABEL}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function Field({ label, value }: { label: string; value: string }): React.ReactElement {
  const isUnknown = value === UNKNOWN_LABEL;
  return (
    <div className="detail__field">
      <dt>{label}</dt>
      <dd className={isUnknown ? 'detail__unknown' : undefined}>{value}</dd>
    </div>
  );
}
