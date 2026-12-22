/**
 * Pure-SVG Multi-Axis Editorial Radar Chart (used for 7-factor Market Fit profiles).
 */

import type { RadarAxis } from './types';

export interface RadarScoreCardProps {
  readonly axes: readonly RadarAxis[];
  readonly size?: number;
  readonly ariaLabel: string;
}

export function RadarScoreCard({
  axes,
  size = 210,
  ariaLabel,
}: RadarScoreCardProps): React.ReactElement {
  const center = size / 2;
  const maxRadius = size * 0.34;
  const count = Math.max(3, axes.length);

  const pointAt = (index: number, ratio: number): [number, number] => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    return [
      center + Math.cos(angle) * maxRadius * ratio,
      center + Math.sin(angle) * maxRadius * ratio,
    ];
  };

  const rings = [0.33, 0.66, 1];
  const dataPoints = axes
    .map((axis, idx) => {
      const ratio = axis.max > 0 ? Math.max(0, Math.min(1, axis.value / axis.max)) : 0;
      const [x, y] = pointAt(idx, ratio);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="ds-radar-chart" role="img" aria-label={ariaLabel}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        {rings.map((ring) => {
          const ringPoints = axes
            .map((_, idx) => {
              const [x, y] = pointAt(idx, ring);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={ring}
              points={ringPoints}
              fill="none"
              stroke="var(--border)"
              strokeWidth="1"
              strokeDasharray={ring < 1 ? '2 2' : undefined}
            />
          );
        })}

        {axes.map((axis, idx) => {
          const [x, y] = pointAt(idx, 1);
          const [lx, ly] = pointAt(idx, 1.24);
          return (
            <g key={axis.id}>
              <line
                x1={center}
                y1={center}
                x2={x}
                y2={y}
                stroke="var(--hairline)"
                strokeWidth="1"
              />
              <text
                x={lx}
                y={ly}
                textAnchor="middle"
                dominantBaseline="middle"
                className="ds-radar-chart__label"
              >
                {axis.label}
              </text>
            </g>
          );
        })}

        <polygon
          points={dataPoints}
          fill="var(--accent)"
          fillOpacity="0.18"
          stroke="var(--accent)"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />

        {axes.map((axis, idx) => {
          const ratio = axis.max > 0 ? Math.max(0, Math.min(1, axis.value / axis.max)) : 0;
          const [x, y] = pointAt(idx, ratio);
          return <circle key={`pt-${axis.id}`} cx={x} cy={y} r="3" fill="var(--accent)" />;
        })}
      </svg>
    </div>
  );
}
