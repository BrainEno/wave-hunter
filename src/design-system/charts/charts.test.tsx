import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DonutChart } from './DonutChart';
import { HorizontalBarChart } from './HorizontalBarChart';
import { RadarScoreCard } from './RadarScoreCard';

describe('Atelier Press Pure-SVG Data Visualizations', () => {
  it('renders DonutChart with segments and legend', () => {
    const html = renderToStaticMarkup(
      <DonutChart
        ariaLabel="Verification breakdown"
        centerValue={25}
        centerLabel="Markets"
        segments={[
          { id: 'verified', label: 'Verified', value: 20, tone: 'ok' },
          { id: 'review', label: 'Needs Review', value: 5, tone: 'warn' },
        ]}
      />,
    );
    expect(html).toContain('ds-donut-chart');
    expect(html).toContain('Verified');
    expect(html).toContain('25');
  });

  it('renders HorizontalBarChart with normalized fill widths', () => {
    const html = renderToStaticMarkup(
      <HorizontalBarChart
        ariaLabel="Genre distribution"
        items={[
          { id: 'fiction', label: 'Fiction', value: 12, tone: 'accent' },
          { id: 'poetry', label: 'Poetry', value: 6, tone: 'brass' },
        ]}
      />,
    );
    expect(html).toContain('width:100%');
    expect(html).toContain('width:50%');
  });

  it('renders RadarScoreCard polygon and axis labels', () => {
    const html = renderToStaticMarkup(
      <RadarScoreCard
        ariaLabel="7-factor market fit"
        axes={[
          { id: 'status', label: 'Status', value: 20, max: 20 },
          { id: 'genre', label: 'Genre', value: 20, max: 20 },
          { id: 'words', label: 'Words', value: 12, max: 15 },
          { id: 'fee', label: 'Fee', value: 15, max: 15 },
        ]}
      />,
    );
    expect(html).toContain('<polygon');
    expect(html).toContain('Status');
    expect(html).toContain('Genre');
  });
});
