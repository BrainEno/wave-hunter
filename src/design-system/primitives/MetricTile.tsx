/**
 * Atelier Press — Tabular-Numeric Editorial Metric Tile.
 */

import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/types';

export type MetricAccent = 'default' | 'accent' | 'ok' | 'warn' | 'danger' | 'brass';

export interface MetricTileProps {
  readonly label: string;
  readonly value: string | number;
  readonly subtitle?: string;
  readonly icon?: IconName;
  readonly accent?: MetricAccent;
  readonly testId?: string;
}

export function MetricTile({
  label,
  value,
  subtitle,
  icon,
  accent = 'default',
  testId,
}: MetricTileProps): React.ReactElement {
  return (
    <div className={`ds-metric ds-metric--${accent}`} data-testid={testId}>
      <div className="ds-metric__top">
        <span className="ds-metric__label">{label}</span>
        {icon !== undefined && (
          <span className="ds-metric__icon">
            <Icon name={icon} size={15} />
          </span>
        )}
      </div>
      <div className="ds-metric__value">{value}</div>
      {subtitle !== undefined && <div className="ds-metric__sub">{subtitle}</div>}
    </div>
  );
}
