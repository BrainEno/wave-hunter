/**
 * Atelier Press — Literary Empty State Component.
 */

import type { ReactNode } from 'react';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/types';

export interface EmptyStateProps {
  readonly icon?: IconName;
  readonly title: string;
  readonly description: string;
  readonly action?: ReactNode;
  readonly testId?: string;
}

export function EmptyState({
  icon = 'book-open',
  title,
  description,
  action,
  testId,
}: EmptyStateProps): React.ReactElement {
  return (
    <div className="ds-empty-state" data-testid={testId}>
      <div className="ds-empty-state__emblem">
        <Icon name={icon} size={24} strokeWidth={1.4} />
      </div>
      <h3 className="ds-empty-state__title">{title}</h3>
      <p className="ds-empty-state__desc">{description}</p>
      {action !== undefined && <div className="ds-empty-state__action">{action}</div>}
    </div>
  );
}
