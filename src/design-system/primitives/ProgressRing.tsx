/**
 * Atelier Press — Crisp Inline-SVG Circular Progress Ring & Meter Bar.
 */

export type MeterTone = 'accent' | 'ok' | 'warn' | 'danger' | 'brass';

export interface ProgressRingProps {
  readonly value: number;
  readonly max?: number;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly tone?: MeterTone;
  readonly label?: string;
}

export function ProgressRing({
  value,
  max = 100,
  size = 54,
  strokeWidth = 4.5,
  tone = 'accent',
  label,
}: ProgressRingProps): React.ReactElement {
  const clamped = Math.max(0, Math.min(max, value));
  const pct = max > 0 ? clamped / max : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct);

  return (
    <div
      className={`ds-progress-ring ds-progress-ring--${tone}`}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-label={label}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle
          className="ds-progress-ring__track"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <circle
          className="ds-progress-ring__fill"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="ds-progress-ring__value">{Math.round(pct * 100)}%</span>
    </div>
  );
}

export interface ProgressBarProps {
  readonly value: number;
  readonly max?: number;
  readonly tone?: MeterTone;
  readonly label?: string;
}

export function ProgressBar({
  value,
  max = 100,
  tone = 'accent',
  label,
}: ProgressBarProps): React.ReactElement {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div
      className={`ds-progress-bar ds-progress-bar--${tone}`}
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <div className="ds-progress-bar__fill" style={{ width: `${pct}%` }} />
    </div>
  );
}
