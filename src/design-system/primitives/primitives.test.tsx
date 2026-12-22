import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  Badge,
  Button,
  Callout,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Kbd,
  MetricTile,
  ProgressBar,
  ProgressRing,
  SectionHeader,
} from './index';

describe('Atelier Press UI Primitives', () => {
  it('renders Button, Badge, Card, and SectionHeader with semantic classes', () => {
    const html = renderToStaticMarkup(
      <Card variant="editorial">
        <CardHeader>
          <SectionHeader
            eyebrow="Folio 01"
            title="Verified Markets"
            subtitle="Source-grounded English literary journals"
          />
        </CardHeader>
        <CardBody>
          <Badge tone="ok" icon="verified" stamp>
            VERIFIED
          </Badge>
          <Button variant="primary" leadingIcon="compass">
            Explore
          </Button>
          <Kbd keys={['⌘', 'K']} />
        </CardBody>
      </Card>,
    );
    expect(html).toContain('ds-card--editorial');
    expect(html).toContain('ds-badge--stamp');
    expect(html).toContain('ds-btn--primary');
    expect(html).toContain('<kbd class="ds-kbd">⌘</kbd>');
  });

  it('renders MetricTile, Callout, EmptyState, ProgressRing, and ProgressBar accurately', () => {
    const html = renderToStaticMarkup(
      <div>
        <MetricTile label="Open Markets" value={14} subtitle="Fee-free: 4" accent="ok" />
        <Callout tone="warn" title="Check deadline">
          Verify official guidelines before submitting.
        </Callout>
        <EmptyState title="No submissions yet" description="Log your first work to begin." />
        <ProgressRing value={78} max={100} label="Fit score" />
        <ProgressBar value={50} max={100} label="Budget" />
      </div>,
    );
    expect(html).toContain('ds-metric--ok');
    expect(html).toContain('78%');
    expect(html).toContain('width:50%');
    expect(html).toContain('ds-callout--warn');
    expect(html).toContain('ds-empty-state');
  });
});
