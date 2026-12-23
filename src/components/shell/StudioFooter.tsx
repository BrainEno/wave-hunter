/**
 * Atelier Press — Literary Colophon Footer.
 */

import { EditorialRule, FolioColophon } from '../../design-system/icons/BrandMark';
import { useI18n } from '../../i18n/I18nContext';

export function StudioFooter({
  onOpenCommandPalette,
  onOpenDesignSystem,
}: {
  readonly onOpenCommandPalette: () => void;
  readonly onOpenDesignSystem: () => void;
}): React.ReactElement {
  const { t } = useI18n();

  return (
    <footer className="studio-footer" data-testid="studio-footer">
      <EditorialRule />
      <div className="studio-footer__row">
        <div className="studio-footer__brand">
          <FolioColophon />
          <span>{t('studio.footerPledge')}</span>
        </div>
        <div className="studio-footer__actions">
          <button type="button" className="studio-footer__link" onClick={onOpenCommandPalette}>
            {t('studio.footerShortcutsHint')}
          </button>
          <span aria-hidden="true">·</span>
          <button type="button" className="studio-footer__link" onClick={onOpenDesignSystem}>
            {t('studio.designSystemBtn')}
          </button>
        </div>
      </div>
    </footer>
  );
}
