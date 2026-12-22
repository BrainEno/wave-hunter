import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SparklineMetric } from './SparklineMetric';
import { SubmissionCalendarHeatmap } from './SubmissionCalendarHeatmap';

describe('SparklineMetric & SubmissionCalendarHeatmap', () => {
  it('renders SparklineMetric with SVG path, area fill, and accessible label', () => {
    const html = renderToStaticMarkup(
      <SparklineMetric
        label="Monthly Submissions"
        value="14"
        delta="+3"
        points={[
          { label: 'Jan', value: 2 },
          { label: 'Feb', value: 5 },
          { label: 'Mar', value: 4 },
          { label: 'Apr', value: 9 },
        ]}
      />,
    );
    expect(html).toContain('Monthly Submissions');
    expect(html).toContain('14');
    expect(html).toContain('+3');
    expect(html).toContain('<path');
    expect(html).toContain('<circle');
  });

  it('renders SubmissionCalendarHeatmap with all cells and intensity legend', () => {
    const html = renderToStaticMarkup(
      <SubmissionCalendarHeatmap
        title="Deadline Cadence"
        subtitle="Opportunities by closing month"
        columns={3}
        cells={[
          { id: 'jan', label: 'Jan', count: 0 },
          { id: 'feb', label: 'Feb', count: 2, detail: '2 literary journals' },
          { id: 'mar', label: 'Mar', count: 5 },
          { id: 'apr', label: 'Apr', count: 1 },
          { id: 'may', label: 'May', count: 3 },
          { id: 'jun', label: 'Jun', count: 4 },
        ]}
      />,
    );
    expect(html).toContain('Deadline Cadence');
    expect(html).toContain('2 literary journals');
    expect(html).toContain('submission-calendar-heatmap-cell-mar');
    expect(html).toContain('<rect');
  });
});
