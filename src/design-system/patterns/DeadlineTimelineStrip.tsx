/**
 * Atelier Press — Pure-SVG Submission Deadline Timeline Strip.
 */

export interface DeadlineMilestone {
  readonly id: string;
  readonly publisher: string;
  readonly daysRemaining: number;
  readonly dateLabel: string;
}

export function DeadlineTimelineStrip({
  milestones,
  horizonDays = 90,
  ariaLabel,
}: {
  readonly milestones: readonly DeadlineMilestone[];
  readonly horizonDays?: number;
  readonly ariaLabel: string;
}): React.ReactElement {
  const clampedHorizon = Math.max(14, horizonDays);

  return (
    <div className="ds-timeline-strip" role="img" aria-label={ariaLabel}>
      <div className="ds-timeline-strip__axis">
        <span>0d</span>
        <span>{Math.round(clampedHorizon / 2)}d</span>
        <span>{clampedHorizon}d+</span>
      </div>
      <div className="ds-timeline-strip__track">
        {milestones.map((m) => {
          const pct = Math.max(2, Math.min(98, (m.daysRemaining / clampedHorizon) * 100));
          const urgency = m.daysRemaining <= 14 ? 'danger' : m.daysRemaining <= 30 ? 'warn' : 'ok';
          return (
            <div
              key={m.id}
              className={`ds-timeline-strip__pin ds-timeline-strip__pin--${urgency}`}
              style={{ left: `${pct}%` }}
              title={`${m.publisher} — ${m.dateLabel} (${m.daysRemaining}d)`}
            >
              <span className="ds-timeline-strip__dot" />
            </div>
          );
        })}
      </div>
    </div>
  );
}
