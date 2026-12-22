/**
 * Editorial Horizontal Bar Chart with tabular numeric alignment.
 */

import type { BarDatum, ChartTone } from './types';

const BAR_TONE_VAR: Readonly<Record<ChartTone, string>> = {
  accent: 'var(--accent)',
  ok: 'var(--ok)',
  warn: 'var(--warn)',
  danger: 'var(--danger)',
  info: 'var(--info)',
  brass: 'var(--brass)',
  muted: 'var(--muted)',
};

export interface HorizontalBarChartProps {
  readonly items: readonly BarDatum[];
  readonly maxOverride?: number;
  readonly ariaLabel: string;
}

export function HorizontalBarChart({
  items,
  maxOverride,
  ariaLabel,
}: HorizontalBarChartProps): React.ReactElement {
  const maxVal =
    maxOverride !== undefined && maxOverride > 0
      ? maxOverride
      : Math.max(1, ...items.map((item) => item.value));

  return (
    <div className="ds-hbar-chart" role="img" aria-label={ariaLabel}>
      {items.map((item) => {
        const pct = Math.max(0, Math.min(100, (item.value / maxVal) * 100));
        return (
          <div key={item.id} className="ds-hbar-chart__row">
            <div className="ds-hbar-chart__meta">
              <span className="ds-hbar-chart__label">{item.label}</span>
              <span className="ds-hbar-chart__value">
                {item.displayValue ?? String(item.value)}
              </span>
            </div>
            <div className="ds-hbar-chart__track">
              <div
                className="ds-hbar-chart__fill"
                style={{ width: `${pct}%`, backgroundColor: BAR_TONE_VAR[item.tone] }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
