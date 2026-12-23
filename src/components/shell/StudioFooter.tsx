import { FolioColophon } from '../../design-system/icons/BrandMark';
import { useI18n } from '../../i18n/I18nContext';

export interface StudioFooterProps {
  readonly onOpenCommandPalette: () => void;
}

export function StudioFooter({ onOpenCommandPalette }: StudioFooterProps): React.ReactElement {
  const { t } = useI18n();

  return (
    <footer className="studio-footer" data-testid="studio-footer">
      <div className="studio-footer__brand">
        <FolioColophon />
        <span>{t('studio.footerPledge')}</span>
      </div>
      <div className="studio-footer__actions">
        <button type="button" className="studio-footer__link" onClick={onOpenCommandPalette}>
          {t('studio.footerShortcutsHint')}
        </button>
      </div>
    </footer>
  );
}
