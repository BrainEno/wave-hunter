/**
 * Atelier Press — Accessible Editorial Slide-Over Drawer.
 */

import { useEffect, type ReactNode } from 'react';
import { Icon } from '../icons/Icon';

export interface DrawerProps {
  readonly open: boolean;
  readonly title: string;
  readonly eyebrow?: string;
  readonly onClose: () => void;
  readonly closeLabel?: string;
  readonly testId?: string;
  readonly children: ReactNode;
}

export function Drawer({
  open,
  title,
  eyebrow,
  onClose,
  closeLabel = 'Close',
  testId,
  children,
}: DrawerProps): React.ReactElement | null {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="ds-drawer-backdrop" onClick={onClose} role="presentation">
      <aside
        className="ds-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        data-testid={testId}
      >
        <header className="ds-drawer__header">
          <div>
            {eyebrow !== undefined && <span className="ds-eyebrow">{eyebrow}</span>}
            <h2 className="ds-drawer__title">{title}</h2>
          </div>
          <button
            type="button"
            className="ds-icon-btn"
            onClick={onClose}
            aria-label={closeLabel}
            data-testid={testId ? `${testId}-close` : undefined}
          >
            <Icon name="close" size={18} />
          </button>
        </header>
        <div className="ds-drawer__body">{children}</div>
      </aside>
    </div>
  );
}
