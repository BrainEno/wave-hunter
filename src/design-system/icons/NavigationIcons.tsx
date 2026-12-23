/**
 * Navigation & Workspace Tool SVG Paths (24x24 viewBox, 1.6px optical stroke).
 */

import type { ReactNode } from 'react';
import type { NavigationIconName } from './types';

export const NAVIGATION_ICON_PATHS: Readonly<Record<NavigationIconName, ReactNode>> = {
  compass: (
    <>
      <circle cx="12" cy="12" r="9.25" />
      <polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3 15.8 8.2" />
    </>
  ),
  layers: (
    <>
      <polygon points="12 3 21 7.8 12 12.6 3 7.8 12 3" />
      <polyline points="3 12.2 12 17 21 12.2" />
      <polyline points="3 16.5 12 21.3 21 16.5" />
    </>
  ),
  columns: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="9" y1="4" x2="9" y2="20" />
      <line x1="15" y1="4" x2="15" y2="20" />
    </>
  ),
  'check-badge': (
    <>
      <path d="M12 3l2.3 1.7 2.8-.2 1.1 2.6 2.5 1.3-.5 2.8 1.5 2.4-1.5 2.4.5 2.8-2.5 1.3-1.1 2.6-2.8-.2L12 21l-2.3-1.7-2.8.2-1.1-2.6-2.5-1.3.5-2.8L2.3 12l1.5-2.4-.5-2.8 2.5-1.3 1.1-2.6 2.8.2L12 3z" />
      <polyline points="9 12.2 11.1 14.3 15.2 9.8" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <line x1="3.5" y1="10" x2="20.5" y2="10" />
      <line x1="8" y1="3" x2="8" y2="7" />
      <line x1="16" y1="3" x2="16" y2="7" />
      <rect x="7.5" y="13" width="3" height="3" rx="0.5" />
    </>
  ),
  bookmark: (
    <>
      <path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-4-6 4V4.5z" />
      <line x1="9.5" y1="8.5" x2="14.5" y2="8.5" />
    </>
  ),
  scales: (
    <>
      <line x1="12" y1="3.5" x2="12" y2="20.5" />
      <line x1="8" y1="20.5" x2="16" y2="20.5" />
      <line x1="5" y1="7.5" x2="19" y2="7.5" />
      <path d="M5 7.5L2.8 13.5a2.6 2.6 0 0 0 4.4 0L5 7.5z" />
      <path d="M19 7.5l-2.2 6a2.6 2.6 0 0 0 4.4 0L19 7.5z" />
    </>
  ),
  feather: (
    <>
      <path d="M20.2 3.8a5.5 5.5 0 0 0-7.8 0L4 12.2V20h7.8l8.4-8.4a5.5 5.5 0 0 0 0-7.8z" />
      <line x1="15.5" y1="8.5" x2="4" y2="20" />
      <line x1="11" y1="15" x2="17" y2="15" />
    </>
  ),
  'shield-audit': (
    <>
      <path d="M12 3l7.5 3v5.8c0 4.6-3.1 8.5-7.5 9.7-4.4-1.2-7.5-5.1-7.5-9.7V6L12 3z" />
      <polyline points="9 12 11.2 14.2 15.5 9.8" />
    </>
  ),
  network: (
    <>
      <circle cx="12" cy="5.5" r="2.3" />
      <circle cx="5.5" cy="17.5" r="2.3" />
      <circle cx="18.5" cy="17.5" r="2.3" />
      <line x1="10.8" y1="7.6" x2="6.7" y2="15.4" />
      <line x1="13.2" y1="7.6" x2="17.3" y2="15.4" />
      <line x1="7.8" y1="17.5" x2="16.2" y2="17.5" />
    </>
  ),
  translate: (
    <>
      <path d="M4 6h9" />
      <path d="M8.5 4v2" />
      <path d="M6 6c.4 3.4 2.5 6.4 5.5 8" />
      <path d="M11 6c-.7 3.2-2.7 6-6 7.8" />
      <path d="M13.5 19l3.2-8.5L20 19" />
      <path d="M14.7 16.2h4.1" />
    </>
  ),
  seal: (
    <>
      <circle cx="12" cy="10" r="6" />
      <circle cx="12" cy="10" r="3" />
      <path d="M8.8 15.2L7 21l5-2.3L17 21l-1.8-5.8" />
    </>
  ),
  command: (
    <>
      <path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z" />
    </>
  ),
  palette: (
    <>
      <path d="M12 3a9 9 0 1 0 0 18h1.5a2.5 2.5 0 0 0 0-5h-.8a1.7 1.7 0 0 1 0-3.4H16a5 5 0 0 0 5-5A4.6 4.6 0 0 0 12 3z" />
      <circle cx="7.5" cy="10.5" r="1" fill="currentColor" />
      <circle cx="10.5" cy="7.5" r="1" fill="currentColor" />
      <circle cx="15" cy="7.5" r="1" fill="currentColor" />
    </>
  ),
  keyboard: (
    <>
      <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
      <line x1="6" y1="9.5" x2="7.5" y2="9.5" />
      <line x1="10.5" y1="9.5" x2="12" y2="9.5" />
      <line x1="15" y1="9.5" x2="18" y2="9.5" />
      <line x1="6" y1="13" x2="8.5" y2="13" />
      <line x1="11.5" y1="13" x2="14" y2="13" />
      <line x1="8" y1="16" x2="16" y2="16" />
    </>
  ),
  density: (
    <>
      <line x1="4" y1="6" x2="20" y2="6" />
      <line x1="4" y1="10" x2="20" y2="10" />
      <line x1="4" y1="14" x2="20" y2="14" />
      <line x1="4" y1="18" x2="20" y2="18" />
    </>
  ),
};
