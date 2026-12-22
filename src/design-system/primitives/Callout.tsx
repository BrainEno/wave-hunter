/**
 * Atelier Press — Editorial Left-Border Callout Primitive.
 */

import type { ReactNode } from 'react';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/types';

export type CalloutTone = 'info' | 'warn' | 'danger' | 'ok' | 'editorial';

const CALLOUT_ICONS: Readonly<Record<CalloutTone, IconName>> = {
  info: 'info',
  warn: 'warning',
  danger: 'danger',
  ok: 'verified',
  editorial: 'feather',
};

export interface CalloutProps {
  readonly tone?: CalloutTone;
  readonly title?: string;
  readonly children: ReactNode;
  readonly testId?: string;
}

export function Callout({
  tone = 'editorial',
  title,
  children,
  testId,
}: CalloutProps): React.ReactElement {
  return (
    <div className={`ds-callout ds-callout--${tone}`} role="note" data-testid={testId}>
      <span className="ds-callout__icon">
        <Icon name={CALLOUT_ICONS[tone]} size={16} />
      </span>
      <div className="ds-callout__content">
        {title !== undefined && <strong className="ds-callout__title">{title}</strong>}
        <div className="ds-callout__body">{children}</div>
      </div>
    </div>
  );
}
