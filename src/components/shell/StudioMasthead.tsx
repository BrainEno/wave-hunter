/**
 * Atelier Press — Magazine-Grade Top Masthead.
 *
 * Presents the bespoke WaveHunter crest, folio edition subtitle, live quick-jump
 * trigger (⌘K), three-surface theme switcher (Paper / Ink / Sepia), reading
 * density toggle, Design System Inspector button, and bilingual EN / 中文 switcher.
 */

import { BrandMark } from '../../design-system/icons/BrandMark';
import { Icon } from '../../design-system/icons/Icon';
import { Kbd } from '../../design-system/primitives/Kbd';
import { useTheme } from '../../design-system/theme/ThemeContext';
import type { ThemeId } from '../../design-system/tokens/themes';
import { useI18n } from '../../i18n/I18nContext';

export interface StudioMastheadProps {
  readonly onOpenCommandPalette: () => void;
  readonly onOpenDesignSystem: () => void;
  readonly onOpenShortcuts: () => void;
}

export function StudioMasthead({
  onOpenCommandPalette,
  onOpenDesignSystem,
  onOpenShortcuts,
}: StudioMastheadProps): React.ReactElement {
  const { locale, setLocale, t } = useI18n();
  const { preferences, setTheme, setDensity } = useTheme();

  const themeOptions: readonly {
    readonly id: ThemeId;
    readonly label: string;
    readonly icon: 'sun' | 'moon' | 'book-open';
  }[] = [
    { id: 'paper', label: t('studio.themePaper'), icon: 'sun' },
    { id: 'ink', label: t('studio.themeInk'), icon: 'moon' },
    { id: 'sepia', label: t('studio.themeSepia'), icon: 'book-open' },
  ];

  return (
    <header className="studio-masthead" data-testid="studio-masthead">
      <div className="studio-masthead__topline">
        <span className="studio-masthead__edition">{t('studio.folioEdition')}</span>
        <span className="privacy-pill">
          <Icon name="lock" size={12} />
          <span>{t('app.protocolPill')}</span>
        </span>
      </div>

      <div className="studio-masthead__main">
        <div className="studio-masthead__brand">
          <BrandMark size={44} />
          <div className="studio-masthead__titles">
            <h1>WaveHunter</h1>
            <p className="app__tagline">{t('app.tagline')}</p>
          </div>
        </div>

        <div className="studio-masthead__toolbar">
          <button
            type="button"
            className="studio-cmd-trigger"
            onClick={onOpenCommandPalette}
            data-testid="command-palette-trigger"
          >
            <Icon name="search" size={14} />
            <span>{t('studio.commandTrigger')}</span>
            <Kbd keys={['⌘', 'K']} />
          </button>

          <div
            className="studio-segmented"
            role="group"
            aria-label={t('studio.themeLabel')}
            data-testid="theme-switcher"
          >
            {themeOptions.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`studio-segmented__btn ${preferences.theme === opt.id ? 'studio-segmented__btn--active' : ''}`}
                aria-pressed={preferences.theme === opt.id}
                onClick={() => setTheme(opt.id)}
                data-testid={`theme-toggle-${opt.id}`}
              >
                <Icon name={opt.icon} size={13} />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="studio-tool-btn"
            onClick={() =>
              setDensity(preferences.density === 'comfortable' ? 'compact' : 'comfortable')
            }
            aria-label={t('studio.densityLabel')}
            title={t('studio.densityLabel')}
            data-testid="density-toggle"
          >
            <Icon name="density" size={14} />
            <span>
              {preferences.density === 'comfortable'
                ? t('studio.densityComfortable')
                : t('studio.densityCompact')}
            </span>
          </button>

          <button
            type="button"
            className="studio-tool-btn"
            onClick={onOpenDesignSystem}
            data-testid="design-system-trigger"
          >
            <Icon name="palette" size={14} />
            <span>{t('studio.designSystemBtn')}</span>
          </button>

          <button
            type="button"
            className="studio-tool-btn studio-tool-btn--icon-only"
            onClick={onOpenShortcuts}
            aria-label={t('studio.shortcutsBtn')}
            title={t('studio.shortcutsBtn')}
            data-testid="shortcuts-trigger"
          >
            <Icon name="keyboard" size={15} />
          </button>

          <div
            className="lang-switcher"
            role="group"
            aria-label={t('lang.label')}
            data-testid="language-switcher"
          >
            <button
              type="button"
              className={`lang-switcher__btn ${locale === 'en' ? 'lang-switcher__btn--active' : ''}`}
              aria-pressed={locale === 'en'}
              onClick={() => setLocale('en')}
              data-testid="lang-toggle-en"
            >
              {t('lang.en')}
            </button>
            <button
              type="button"
              className={`lang-switcher__btn ${locale === 'zh-CN' ? 'lang-switcher__btn--active' : ''}`}
              aria-pressed={locale === 'zh-CN'}
              onClick={() => setLocale('zh-CN')}
              data-testid="lang-toggle-zh"
            >
              {t('lang.zh')}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
