/**
 * Atelier Press — Keyboard Shortcuts Guide Modal.
 */

import { useEffect } from 'react';
import { Icon } from '../../design-system/icons/Icon';
import { Kbd } from '../../design-system/primitives/Kbd';
import { useI18n } from '../../i18n/I18nContext';

export interface ShortcutsModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps): React.ReactElement | null {
  const { t } = useI18n();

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

  const rows: readonly { readonly keys: readonly string[]; readonly label: string }[] = [
    { keys: ['⌘ / Ctrl', 'K'], label: t('shortcuts.openCommand') },
    { keys: ['Esc'], label: t('shortcuts.closeOverlay') },
    { keys: ['Alt', 'T'], label: t('shortcuts.cycleTheme') },
    { keys: ['?'], label: t('shortcuts.openShortcuts') },
  ];

  return (
    <div className="ds-modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="ds-shortcuts-modal"
        role="dialog"
        aria-modal="true"
        aria-label={t('shortcuts.title')}
        onClick={(e) => e.stopPropagation()}
        data-testid="shortcuts-modal"
      >
        <header className="ds-shortcuts-modal__header">
          <div>
            <span className="ds-eyebrow">{t('shortcuts.eyebrow')}</span>
            <h2>{t('shortcuts.title')}</h2>
          </div>
          <button type="button" className="ds-icon-btn" onClick={onClose} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </header>
        <ul className="ds-shortcuts-list">
          {rows.map((row) => (
            <li key={row.label} className="ds-shortcuts-list__row">
              <span>{row.label}</span>
              <Kbd keys={row.keys} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
