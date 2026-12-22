/**
 * Atelier Press — Accessible Segmented Control Pattern.
 */

import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/types';

export interface SegmentedOption<T extends string> {
  readonly value: T;
  readonly label: string;
  readonly icon?: IconName;
  readonly testId?: string;
}

export interface SegmentedControlProps<T extends string> {
  readonly ariaLabel: string;
  readonly value: T;
  readonly options: readonly SegmentedOption<T>[];
  readonly onChange: (next: T) => void;
  readonly testId?: string;
}

export function SegmentedControl<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  testId,
}: SegmentedControlProps<T>): React.ReactElement {
  return (
    <div className="ds-segmented" role="group" aria-label={ariaLabel} data-testid={testId}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            className={`ds-segmented__item ${active ? 'ds-segmented__item--active' : ''}`}
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            data-testid={opt.testId}
          >
            {opt.icon !== undefined && <Icon name={opt.icon} size={13} />}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}
