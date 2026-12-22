/**
 * Atelier Press — Bespoke Editorial SVG Iconography Types.
 */

export type NavigationIconName =
  | 'compass'
  | 'layers'
  | 'columns'
  | 'check-badge'
  | 'calendar'
  | 'bookmark'
  | 'scales'
  | 'feather'
  | 'shield-audit'
  | 'network'
  | 'translate'
  | 'seal'
  | 'command'
  | 'palette'
  | 'keyboard'
  | 'density';

export type StatusIconName =
  | 'search'
  | 'filter'
  | 'verified'
  | 'warning'
  | 'danger'
  | 'info'
  | 'lock'
  | 'clock'
  | 'download'
  | 'external-link'
  | 'copy'
  | 'check'
  | 'close'
  | 'sun'
  | 'moon'
  | 'book-open'
  | 'sparkles'
  | 'arrow-right';

export type IconName = NavigationIconName | StatusIconName;

export interface IconProps {
  readonly name: IconName;
  readonly size?: number;
  readonly strokeWidth?: number;
  readonly className?: string;
  readonly title?: string;
}
