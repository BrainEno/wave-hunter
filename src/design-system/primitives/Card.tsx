/**
 * Atelier Press — Composable Editorial Card Primitives.
 */

import type { HTMLAttributes, ReactNode } from 'react';

export type CardVariant = 'elevated' | 'outlined' | 'editorial' | 'sunken';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  readonly variant?: CardVariant;
  readonly padded?: boolean;
  readonly children: ReactNode;
}

export function Card({
  variant = 'elevated',
  padded = true,
  className,
  children,
  ...rest
}: CardProps): React.ReactElement {
  const classes = ['ds-card', `ds-card--${variant}`, padded ? 'ds-card--padded' : '', className]
    .filter(Boolean)
    .join(' ');
  return (
    <div className={classes} {...rest}>
      {children}
    </div>
  );
}

export function CardHeader({
  className,
  children,
}: {
  readonly className?: string;
  readonly children: ReactNode;
}): React.ReactElement {
  return (
    <div className={className ? `ds-card__header ${className}` : 'ds-card__header'}>{children}</div>
  );
}

export function CardBody({
  className,
  children,
}: {
  readonly className?: string;
  readonly children: ReactNode;
}): React.ReactElement {
  return (
    <div className={className ? `ds-card__body ${className}` : 'ds-card__body'}>{children}</div>
  );
}

export function CardFooter({
  className,
  children,
}: {
  readonly className?: string;
  readonly children: ReactNode;
}): React.ReactElement {
  return (
    <div className={className ? `ds-card__footer ${className}` : 'ds-card__footer'}>{children}</div>
  );
}
