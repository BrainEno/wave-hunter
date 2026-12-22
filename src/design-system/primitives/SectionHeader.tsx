/**
 * Atelier Press — Editorial Section Masthead Header.
 */

import type { ReactNode } from 'react';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/types';

export interface SectionHeaderProps {
  readonly eyebrow?: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly icon?: IconName;
  readonly actions?: ReactNode;
}

export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  icon,
  actions,
}: SectionHeaderProps): React.ReactElement {
  return (
    <header className="ds-section-header">
      <div className="ds-section-header__copy">
        {eyebrow !== undefined && (
          <span className="ds-eyebrow">
            {icon !== undefined && <Icon name={icon} size={13} />}
            <span>{eyebrow}</span>
          </span>
        )}
        <h2 className="ds-section-header__title">{title}</h2>
        {subtitle !== undefined && <p className="ds-section-header__subtitle">{subtitle}</p>}
      </div>
      {actions !== undefined && <div className="ds-section-header__actions">{actions}</div>}
    </header>
  );
}
