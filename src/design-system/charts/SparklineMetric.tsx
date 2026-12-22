/**
 * Atelier Press — Pure-SVG Editorial Sparkline Metric
 *
 * Compact KPI tile paired with an accessible inline SVG area/line sparkline
 * for tracking monthly submission velocity, response latency, or freshness trends.
 */

export interface SparklinePoint {
  readonly label: string;
  readonly value: number;
}

export interface SparklineMetricProps {
  readonly label: string;
  readonly value: string;
  readonly delta?: string;
  readonly points: readonly SparklinePoint[];
  readonly strokeColor?: string;
  readonly width?: number;
  readonly height?: number;
  readonly testId?: string;
}

export function SparklineMetric({
  label,
  value,
  delta,
  points,
  strokeColor = 'var(--accent-primary)',
  width = 128,
  height = 36,
  testId = 'sparkline-metric',
}: SparklineMetricProps): React.ReactElement {
  const padX = 4;
  const padY = 4;
  const innerW = Math.max(1, width - padX * 2);
  const innerH = Math.max(1, height - padY * 2);

  const values = points.map((p) => p.value);
  const minVal = values.length > 0 ? Math.min(...values) : 0;
  const maxVal = values.length > 0 ? Math.max(...values) : 1;
  const span = maxVal - minVal === 0 ? 1 : maxVal - minVal;

  const coords = points.map((pt, index) => {
    const x =
      points.length <= 1 ? padX + innerW / 2 : padX + (index / (points.length - 1)) * innerW;
    const y = padY + innerH - ((pt.value - minVal) / span) * innerH;
    return { x, y, pt };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const lastCoord = coords[coords.length - 1];
  const firstCoord = coords[0];
  const areaPath =
    coords.length >= 2 && firstCoord !== undefined && lastCoord !== undefined
      ? `${linePath} L ${lastCoord.x.toFixed(1)} ${(height - padY).toFixed(1)} L ${firstCoord.x.toFixed(1)} ${(height - padY).toFixed(1)} Z`
      : '';

  return (
    <div className="ds-sparkline-metric" data-testid={testId}>
      <div className="ds-sparkline-metric__text">
        <span className="ds-sparkline-metric__label">{label}</span>
        <div className="ds-sparkline-metric__value-row">
          <strong className="ds-sparkline-metric__value">{value}</strong>
          {delta !== undefined && <span className="ds-sparkline-metric__delta">{delta}</span>}
        </div>
      </div>
      {coords.length > 0 && (
        <svg
          className="ds-sparkline-metric__svg"
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`${label}: ${value}`}
        >
          {areaPath.length > 0 && (
            <path d={areaPath} fill={strokeColor} fillOpacity={0.12} stroke="none" />
          )}
          {linePath.length > 0 && (
            <path
              d={linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth={1.8}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {lastCoord !== undefined && (
            <circle cx={lastCoord.x} cy={lastCoord.y} r={2.6} fill={strokeColor}>
              <title>{`${lastCoord.pt.label}: ${String(lastCoord.pt.value)}`}</title>
            </circle>
          )}
        </svg>
      )}
    </div>
  );
}
