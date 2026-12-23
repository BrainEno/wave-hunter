/**
 * Semantic Status, Action & Theme SVG Paths (24x24 viewBox, 1.6px optical stroke).
 */

import type { ReactNode } from 'react';
import type { StatusIconName } from './types';

export const STATUS_ICON_PATHS: Readonly<Record<StatusIconName, ReactNode>> = {
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.8" />
      <line x1="15.8" y1="15.8" x2="20.5" y2="20.5" />
    </>
  ),
  filter: (
    <>
      <polygon points="3.5 5 20.5 5 14 12.6 14 18.8 10 20.5 10 12.6 3.5 5" />
    </>
  ),
  verified: (
    <>
      <circle cx="12" cy="12" r="9" />
      <polyline points="8.5 12.2 10.9 14.6 15.8 9.5" />
    </>
  ),
  warning: (
    <>
      <path d="M10.4 4.2L2.8 18a1.8 1.8 0 0 0 1.6 2.7h15.2a1.8 1.8 0 0 0 1.6-2.7L13.6 4.2a1.8 1.8 0 0 0-3.2 0z" />
      <line x1="12" y1="9.5" x2="12" y2="13.8" />
      <circle cx="12" cy="17" r="0.8" fill="currentColor" />
    </>
  ),
  danger: (
    <>
      <polygon points="7.9 3 16.1 3 21 7.9 21 16.1 16.1 21 7.9 21 3 16.1 3 7.9 7.9 3" />
      <line x1="12" y1="8.2" x2="12" y2="13.2" />
      <circle cx="12" cy="16.4" r="0.8" fill="currentColor" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <line x1="12" y1="11" x2="12" y2="16.5" />
      <circle cx="12" cy="8" r="0.8" fill="currentColor" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="2" />
      <path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15.5 14" />
    </>
  ),
  download: (
    <>
      <path d="M12 4v11.5" />
      <polyline points="7.5 11.5 12 16 16.5 11.5" />
      <path d="M4.5 19.5h15" />
    </>
  ),
  'external-link': (
    <>
      <path d="M14 4.5h5.5V10" />
      <line x1="10.5" y1="13.5" x2="19.5" y2="4.5" />
      <path d="M18.5 14v4.5a1.5 1.5 0 0 1-1.5 1.5H6a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 6 5.5h4.5" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5.5 15H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v.5" />
    </>
  ),
  check: <polyline points="5 12.5 9.8 17.2 19 7.5" />,
  close: (
    <>
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4.2" />
      <line x1="12" y1="2.5" x2="12" y2="5" />
      <line x1="12" y1="19" x2="12" y2="21.5" />
      <line x1="4.8" y1="4.8" x2="6.6" y2="6.6" />
      <line x1="17.4" y1="17.4" x2="19.2" y2="19.2" />
      <line x1="2.5" y1="12" x2="5" y2="12" />
      <line x1="19" y1="12" x2="21.5" y2="12" />
      <line x1="4.8" y1="19.2" x2="6.6" y2="17.4" />
      <line x1="17.4" y1="6.6" x2="19.2" y2="4.8" />
    </>
  ),
  moon: (
    <>
      <path d="M20 14.5A8.2 8.2 0 0 1 9.5 4a8.2 8.2 0 1 0 10.5 10.5z" />
    </>
  ),
  'book-open': (
    <>
      <path d="M2.5 5.5h6.5a3 3 0 0 1 3 3v11a2.5 2.5 0 0 0-2.5-2.5h-7v-11.5z" />
      <path d="M21.5 5.5H15a3 3 0 0 0-3 3v11a2.5 2.5 0 0 1 2.5-2.5h7v-11.5z" />
    </>
  ),
  sparkles: (
    <>
      <path d="M12 3l1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7L12 3z" />
      <path d="M18.5 16l.7 2.1 2.1.7-2.1.7-.7 2.1-.7-2.1-2.1-.7 2.1-.7.7-2.1z" />
    </>
  ),
  'arrow-right': (
    <>
      <line x1="4.5" y1="12" x2="19.5" y2="12" />
      <polyline points="13.5 6 19.5 12 13.5 18" />
    </>
  ),
};
