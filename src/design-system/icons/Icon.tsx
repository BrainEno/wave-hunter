/**
 * Unified Atelier Press `<Icon />` component.
 */

import type { ReactNode } from 'react';
import { NAVIGATION_ICON_PATHS } from './NavigationIcons';
import { STATUS_ICON_PATHS } from './StatusIcons';
import type { IconName, IconProps } from './types';

export const ALL_ICON_PATHS: Readonly<Record<IconName, ReactNode>> = {
  ...NAVIGATION_ICON_PATHS,
  ...STATUS_ICON_PATHS,
};

export const ALL_ICON_NAMES: readonly IconName[] = Object.keys(ALL_ICON_PATHS) as IconName[];

export function Icon({
  name,
  size = 16,
  strokeWidth = 1.65,
  className,
  title,
}: IconProps): React.ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className ? `ds-icon ${className}` : 'ds-icon'}
      aria-hidden={title === undefined}
      role={title !== undefined ? 'img' : undefined}
    >
      {title !== undefined && <title>{title}</title>}
      {ALL_ICON_PATHS[name]}
    </svg>
  );
}
