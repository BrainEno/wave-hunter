/**
 * Pure-SVG Editorial Donut Chart with centered tabular total & legend.
 */

import type { ChartTone, DonutSegment } from './types';

const TONE_COLOR_VAR: Readonly<Record<ChartTone, string>> = {
  accent: 'var(--accent)',
  ok: 'var(--ok)',
  warn: 'var(--warn)',
  danger: 'var(--danger)',
  info: 'var(--info)',
  brass: 'var(--brass)',
  muted: 'var(--border-strong)',
};

export interface DonutChartProps {
  readonly segments: readonly DonutSegment[];
  readonly centerValue: string | number;
  readonly centerLabel: string;
  readonly size?: number;
  readonly thickness?: number;
  readonly ariaLabel: string;
}

export function DonutChart({
  segments,
  centerValue,
  centerLabel,
  size = 132,
  thickness = 14,
  ariaLabel,
}: DonutChartProps): React.ReactElement {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;

  let cumulativeFraction = 0;

  return (
    <div className="ds-donut-chart" role="img" aria-label={ariaLabel}>
      <div className="ds-donut-chart__canvas" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--hairline)"
            strokeWidth={thickness}
          />
          {total > 0 &&
            segments.map((seg) => {
              const frac = Math.max(0, seg.value) / total;
              const dashLength = frac * circumference;
              const dashOffset = -cumulativeFraction * circumference;
              cumulativeFraction += frac;
              if (seg.value <= 0) return null;
              return (
                <circle
                  key={seg.id}
                  cx={size / 2}
                  cy={size / 2}
                  r={radius}
                  fill="none"
                  stroke={TONE_COLOR_VAR[seg.tone]}
                  strokeWidth={thickness}
                  strokeDasharray={`${dashLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  transform={`rotate(-90 ${size / 2} ${size / 2})`}
                />
              );
            })}
        </svg>
        <div className="ds-donut-chart__center">
          <span className="ds-donut-chart__value">{centerValue}</span>
          <span className="ds-donut-chart__label">{centerLabel}</span>
        </div>
      </div>

      <ul className="ds-donut-chart__legend">
        {segments.map((seg) => (
          <li key={seg.id} className="ds-donut-chart__legend-item">
            <span
              className="ds-donut-chart__swatch"
              style={{ backgroundColor: TONE_COLOR_VAR[seg.tone] }}
            />
            <span className="ds-donut-chart__legend-label">{seg.label}</span>
            <span className="ds-donut-chart__legend-val">{seg.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
