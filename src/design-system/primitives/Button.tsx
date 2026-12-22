/**
 * Atelier Press — Editorial Button Primitive.
 */

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/types';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'editorial';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly leadingIcon?: IconName;
  readonly trailingIcon?: IconName;
  readonly children: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  leadingIcon,
  trailingIcon,
  className,
  type = 'button',
  children,
  ...rest
}: ButtonProps): React.ReactElement {
  const classes = ['ds-btn', `ds-btn--${variant}`, `ds-btn--${size}`, className]
    .filter(Boolean)
    .join(' ');
  const iconSize = size === 'sm' ? 14 : size === 'lg' ? 18 : 15;

  return (
    <button type={type} className={classes} {...rest}>
      {leadingIcon !== undefined && <Icon name={leadingIcon} size={iconSize} />}
      <span>{children}</span>
      {trailingIcon !== undefined && <Icon name={trailingIcon} size={iconSize} />}
    </button>
  );
}
