import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DeadlineTimelineStrip } from './DeadlineTimelineStrip';
import { EditorialStatBand } from './EditorialStatBand';
import { FilterChipBar } from './FilterChipBar';
import { KeyValueList } from './KeyValueList';
import { SegmentedControl } from './SegmentedControl';
import { StatusRibbon } from './StatusRibbon';

describe('Atelier Press Editorial Patterns', () => {
  it('renders SegmentedControl, FilterChipBar, KeyValueList, StatBand, TimelineStrip, and StatusRibbon', () => {
    const html = renderToStaticMarkup(
      <div>
        <SegmentedControl
          ariaLabel="View mode"
          value="split"
          onChange={() => undefined}
          options={[
            { value: 'split', label: 'Split' },
            { value: 'grid', label: 'Grid' },
          ]}
        />
        <FilterChipBar
          ariaLabel="Quick filters"
          onToggle={() => undefined}
          onClearAll={() => undefined}
          chips={[
            { id: 'free', label: 'Fee-Free', count: 5, active: true },
            { id: 'sim', label: 'Simultaneous', count: 9, active: false },
          ]}
        />
        <KeyValueList
          entries={[
            { id: 'fee', label: 'Reading Fee', value: '$0 USD', mono: true },
            { id: 'sim', label: 'Simultaneous', value: 'Allowed' },
          ]}
        />
        <EditorialStatBand items={[{ id: 'open', label: 'Open', value: 14, note: 'verified' }]} />
        <DeadlineTimelineStrip
          ariaLabel="Deadlines"
          milestones={[{ id: 'm1', publisher: 'One Story', daysRemaining: 12, dateLabel: 'Jan 4' }]}
        />
        <StatusRibbon status="open" label="OPEN" />
      </div>,
    );

    expect(html).toContain('ds-segmented__item--active');
    expect(html).toContain('ds-chip--active');
    expect(html).toContain('ds-kv-list');
    expect(html).toContain('ds-stat-band');
    expect(html).toContain('ds-timeline-strip__pin--danger');
    expect(html).toContain('ds-status-ribbon--open');
  });
});
