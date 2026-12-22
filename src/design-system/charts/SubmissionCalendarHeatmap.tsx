/**
 * Atelier Press — Pure-SVG Editorial Calendar Heatmap
 *
 * Displays a 12-month or multi-week literary deadline & submission density
 * grid with zero third-party charting dependencies, full CSP compliance,
 * and WCAG-safe luminance steps.
 */

export interface HeatmapCell {
  readonly id: string;
  readonly label: string;
  readonly count: number;
  readonly detail?: string;
}

export interface SubmissionCalendarHeatmapProps {
  readonly title: string;
  readonly subtitle?: string;
  readonly cells: readonly HeatmapCell[];
  readonly columns?: number;
  readonly onSelectCell?: (cell: HeatmapCell) => void;
  readonly legendLowLabel?: string;
  readonly legendHighLabel?: string;
  readonly testId?: string;
}

function intensityLevel(count: number, maxCount: number): 0 | 1 | 2 | 3 | 4 {
  if (count <= 0 || maxCount <= 0) {
    return 0;
  }
  const ratio = count / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export function SubmissionCalendarHeatmap({
  title,
  subtitle,
  cells,
  columns = 6,
  onSelectCell,
  legendLowLabel = 'Less',
  legendHighLabel = 'More',
  testId = 'submission-calendar-heatmap',
}: SubmissionCalendarHeatmapProps): React.ReactElement {
  const maxCount = cells.reduce((acc, cell) => Math.max(acc, cell.count), 0);
  const safeCols = Math.max(1, columns);
  const rows = Math.max(1, Math.ceil(cells.length / safeCols));

  const cellW = 54;
  const cellH = 34;
  const gap = 6;
  const pad = 4;
  const svgW = pad * 2 + safeCols * cellW + (safeCols - 1) * gap;
  const svgH = pad * 2 + rows * cellH + (rows - 1) * gap;

  const fillByLevel: Record<0 | 1 | 2 | 3 | 4, string> = {
    0: 'var(--bg-sunken)',
    1: 'color-mix(in srgb, var(--accent-primary) 22%, var(--bg-surface))',
    2: 'color-mix(in srgb, var(--accent-primary) 44%, var(--bg-surface))',
    3: 'color-mix(in srgb, var(--accent-primary) 70%, var(--bg-surface))',
    4: 'var(--accent-primary)',
  };

  const textByLevel: Record<0 | 1 | 2 | 3 | 4, string> = {
    0: 'var(--ink-muted)',
    1: 'var(--ink-primary)',
    2: 'var(--ink-primary)',
    3: 'var(--ink-on-accent)',
    4: 'var(--ink-on-accent)',
  };

  return (
    <section className="ds-heatmap" data-testid={testId} aria-label={title}>
      <div className="ds-heatmap__header">
        <div>
          <h4 className="ds-heatmap__title">{title}</h4>
          {subtitle !== undefined && <p className="ds-heatmap__subtitle">{subtitle}</p>}
        </div>
        <div className="ds-heatmap__legend" aria-hidden="true">
          <span>{legendLowLabel}</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className="ds-heatmap__swatch"
              style={{ background: fillByLevel[lvl] }}
            />
          ))}
          <span>{legendHighLabel}</span>
        </div>
      </div>

      <svg
        className="ds-heatmap__svg"
        viewBox={`0 0 ${svgW} ${svgH}`}
        role="img"
        aria-label={title}
      >
        {cells.map((cell, index) => {
          const col = index % safeCols;
          const row = Math.floor(index / safeCols);
          const x = pad + col * (cellW + gap);
          const y = pad + row * (cellH + gap);
          const lvl = intensityLevel(cell.count, maxCount);

          return (
            <g
              key={cell.id}
              transform={`translate(${x}, ${y})`}
              style={{ cursor: onSelectCell !== undefined ? 'pointer' : 'default' }}
              onClick={onSelectCell !== undefined ? () => onSelectCell(cell) : undefined}
              data-testid={`${testId}-cell-${cell.id}`}
            >
              <title>
                {`${cell.label}: ${String(cell.count)}${cell.detail !== undefined ? ` — ${cell.detail}` : ''}`}
              </title>
              <rect
                width={cellW}
                height={cellH}
                rx={6}
                fill={fillByLevel[lvl]}
                stroke="var(--border-subtle)"
                strokeWidth={1}
              />
              <text
                x={cellW / 2}
                y={14}
                textAnchor="middle"
                fontSize={9}
                fontWeight={600}
                fill={textByLevel[lvl]}
              >
                {cell.label}
              </text>
              <text
                x={cellW / 2}
                y={27}
                textAnchor="middle"
                fontSize={10}
                fontWeight={700}
                fill={textByLevel[lvl]}
              >
                {cell.count}
              </text>
            </g>
          );
        })}
      </svg>
    </section>
  );
}
