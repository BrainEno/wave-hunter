/**
 * Atelier Press — Composable Quick-Filter Chip Bar Pattern.
 */

import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/types';

export interface FilterChipItem {
  readonly id: string;
  readonly label: string;
  readonly count?: number;
  readonly icon?: IconName;
  readonly active: boolean;
  readonly testId?: string;
}

export interface FilterChipBarProps {
  readonly ariaLabel: string;
  readonly chips: readonly FilterChipItem[];
  readonly onToggle: (id: string) => void;
  readonly onClearAll?: () => void;
  readonly clearLabel?: string;
  readonly testId?: string;
}

export function FilterChipBar({
  ariaLabel,
  chips,
  onToggle,
  onClearAll,
  clearLabel = 'Clear',
  testId,
}: FilterChipBarProps): React.ReactElement {
  const activeCount = chips.filter((c) => c.active).length;

  return (
    <div className="ds-chip-bar" role="group" aria-label={ariaLabel} data-testid={testId}>
      {chips.map((chip) => (
        <button
          key={chip.id}
          type="button"
          className={`ds-chip ${chip.active ? 'ds-chip--active' : ''}`}
          aria-pressed={chip.active}
          onClick={() => onToggle(chip.id)}
          data-testid={chip.testId}
        >
          {chip.icon !== undefined && <Icon name={chip.icon} size={13} />}
          <span>{chip.label}</span>
          {chip.count !== undefined && <span className="ds-chip__count">{chip.count}</span>}
        </button>
      ))}

      {activeCount > 0 && onClearAll !== undefined && (
        <button
          type="button"
          className="ds-chip ds-chip--clear"
          onClick={onClearAll}
          data-testid={testId ? `${testId}-clear` : undefined}
        >
          <Icon name="close" size={12} />
          <span>{clearLabel}</span>
        </button>
      )}
    </div>
  );
}
