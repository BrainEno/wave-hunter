/**
 * Atelier Press — Semantic Badge & Editorial Stamp Primitive.
 */

import type { ReactNode } from 'react';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/types';

export type BadgeTone = 'neutral' | 'vermilion' | 'brass' | 'ok' | 'warn' | 'danger' | 'info';

export interface BadgeProps {
  readonly tone?: BadgeTone;
  readonly icon?: IconName;
  readonly stamp?: boolean;
  readonly className?: string;
  readonly testId?: string;
  readonly children: ReactNode;
}

export function Badge({
  tone = 'neutral',
  icon,
  stamp = false,
  className,
  testId,
  children,
}: BadgeProps): React.ReactElement {
  const classes = ['ds-badge', `ds-badge--${tone}`, stamp ? 'ds-badge--stamp' : '', className]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={classes} data-testid={testId}>
      {icon !== undefined && <Icon name={icon} size={12} strokeWidth={2} />}
      <span>{children}</span>
    </span>
  );
}
