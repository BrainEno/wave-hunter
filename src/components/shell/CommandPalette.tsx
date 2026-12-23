/**
 * Atelier Press — Keyboard-First Quick Jump Command Palette (⌘K / Ctrl+K).
 *
 * Lets writers instantaneously jump to any of the 12 workspace modules, open
 * any catalog publisher directly in Discovery, switch themes (Paper/Ink/Sepia),
 * toggle density, or switch between English and Simplified Chinese.
 */

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../../design-system/icons/Icon';
import type { IconName } from '../../design-system/icons/types';
import { Kbd } from '../../design-system/primitives/Kbd';
import { useTheme } from '../../design-system/theme/ThemeContext';
import type { Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import { ALL_NAV_ITEMS, type WorkspaceTab } from './navigationConfig';

export interface CommandEntry {
  readonly id: string;
  readonly group: 'nav' | 'publisher' | 'appearance';
  readonly title: string;
  readonly subtitle: string;
  readonly icon: IconName;
  readonly searchText: string;
  readonly run: () => void;
}

export function filterCommandEntries(
  entries: readonly CommandEntry[],
  query: string,
): readonly CommandEntry[] {
  const q = query.trim().toLowerCase();
  if (q === '') return entries.slice(0, 18);
  return entries.filter((entry) => entry.searchText.includes(q)).slice(0, 18);
}

export interface CommandPaletteProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onSelectTab: (tab: WorkspaceTab) => void;
  readonly onSelectPublisher: (opportunityId: string) => void;
  readonly opportunities: readonly Opportunity[];
}

export function CommandPalette({
  open,
  onClose,
  onSelectTab,
  onSelectPublisher,
  opportunities,
}: CommandPaletteProps): React.ReactElement | null {
  const { locale, setLocale, t } = useI18n();
  const { setTheme, setDensity } = useTheme();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const allEntries = useMemo<readonly CommandEntry[]>(() => {
    const navEntries: CommandEntry[] = ALL_NAV_ITEMS.map((item) => {
      const label = t(item.labelKey);
      return {
        id: `nav-${item.id}`,
        group: 'nav',
        title: label,
        subtitle: locale === 'zh-CN' ? '工作区模块' : 'Workspace module',
        icon: item.icon,
        searchText: `${label} ${item.id} ${item.keywords.join(' ')}`.toLowerCase(),
        run: () => {
          onSelectTab(item.id);
          onClose();
        },
      };
    });

    const appearanceEntries: CommandEntry[] = [
      {
        id: 'theme-paper',
        group: 'appearance',
        title: locale === 'zh-CN' ? '切换主题：印社棉纸 (Paper)' : 'Theme: Atelier Paper',
        subtitle: locale === 'zh-CN' ? '典藏棉纸浅色主题' : 'Warm archival cotton surface',
        icon: 'sun',
        searchText: 'theme paper light cotton 主题 棉纸 浅色',
        run: () => {
          setTheme('paper');
          onClose();
        },
      },
      {
        id: 'theme-ink',
        group: 'appearance',
        title: locale === 'zh-CN' ? '切换主题：夜灯松烟 (Ink)' : 'Theme: Nocturne Ink',
        subtitle: locale === 'zh-CN' ? '低眩光深夜护眼模式' : 'Low-glare dark writing desk',
        icon: 'moon',
        searchText: 'theme ink dark night 主题 松烟 深色 暗色',
        run: () => {
          setTheme('ink');
          onClose();
        },
      },
      {
        id: 'theme-sepia',
        group: 'appearance',
        title: locale === 'zh-CN' ? '切换主题：古籍清样 (Sepia)' : 'Theme: Archival Sepia',
        subtitle:
          locale === 'zh-CN' ? '温和护眼校样暖黄纸面' : 'Warm vintage galley proof parchment',
        icon: 'book-open',
        searchText: 'theme sepia parchment warm 主题 清样 护眼 暖黄',
        run: () => {
          setTheme('sepia');
          onClose();
        },
      },
      {
        id: 'density-compact',
        group: 'appearance',
        title: locale === 'zh-CN' ? '切换紧凑排布密度' : 'Switch to Compact Density',
        subtitle: locale === 'zh-CN' ? '适合多刊物高密度筛选' : 'High-density screening view',
        icon: 'density',
        searchText: 'density compact dense 紧凑 密度',
        run: () => {
          setDensity('compact');
          onClose();
        },
      },
      {
        id: 'density-comfortable',
        group: 'appearance',
        title: locale === 'zh-CN' ? '切换舒朗文学排布密度' : 'Switch to Editorial Density',
        subtitle: locale === 'zh-CN' ? '宽松留白的杂志阅读节奏' : 'Airy magazine reading rhythm',
        icon: 'density',
        searchText: 'density comfortable editorial airy 舒朗 宽松 密度',
        run: () => {
          setDensity('comfortable');
          onClose();
        },
      },
      {
        id: 'lang-switch',
        group: 'appearance',
        title: locale === 'zh-CN' ? 'Switch interface to English' : '切换界面语言为简体中文',
        subtitle: 'EN / 简体中文',
        icon: 'translate',
        searchText: 'language english chinese zh en 语言 中文 英文',
        run: () => {
          setLocale(locale === 'zh-CN' ? 'en' : 'zh-CN');
          onClose();
        },
      },
    ];

    const publisherEntries: CommandEntry[] = opportunities.map((opp) => ({
      id: `pub-${opp.id}`,
      group: 'publisher',
      title: opp.publisher,
      subtitle: `${opp.title} · ${opp.status.toUpperCase()}`,
      icon: 'bookmark',
      searchText:
        `${opp.publisher} ${opp.title} ${opp.genres.join(' ')} ${opp.status}`.toLowerCase(),
      run: () => {
        onSelectPublisher(opp.id);
        onClose();
      },
    }));

    return [...navEntries, ...appearanceEntries, ...publisherEntries];
  }, [
    locale,
    onClose,
    onSelectPublisher,
    onSelectTab,
    opportunities,
    setDensity,
    setLocale,
    setTheme,
    t,
  ]);

  const filtered = useMemo(() => filterCommandEntries(allEntries, query), [allEntries, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) =>
        filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length,
      );
      return;
    }
    if (event.key === 'Enter' && filtered[activeIndex] !== undefined) {
      event.preventDefault();
      filtered[activeIndex].run();
    }
  };

  return (
    <div className="ds-modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="ds-command-palette"
        role="dialog"
        aria-modal="true"
        aria-label={t('studio.commandTrigger')}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
        data-testid="command-palette"
      >
        <div className="ds-command-palette__input-row">
          <Icon name="search" size={17} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
            placeholder={t('studio.commandPlaceholder')}
            className="ds-command-palette__input"
            data-testid="command-palette-input"
          />
          <Kbd keys={['Esc']} />
        </div>

        <div className="ds-command-palette__list" role="listbox">
          {filtered.length === 0 ? (
            <p className="ds-command-palette__empty">{t('studio.commandNoResults')}</p>
          ) : (
            filtered.map((entry, idx) => (
              <button
                key={entry.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`ds-command-palette__item ${idx === activeIndex ? 'ds-command-palette__item--active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={entry.run}
                data-testid={`cmd-item-${entry.id}`}
              >
                <span className="ds-command-palette__icon">
                  <Icon name={entry.icon} size={15} />
                </span>
                <span className="ds-command-palette__copy">
                  <strong>{entry.title}</strong>
                  <span>{entry.subtitle}</span>
                </span>
                <span className="ds-command-palette__tag">
                  {entry.group === 'nav'
                    ? t('studio.commandGroupNav')
                    : entry.group === 'publisher'
                      ? t('studio.commandGroupPublishers')
                      : t('studio.commandGroupAppearance')}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
