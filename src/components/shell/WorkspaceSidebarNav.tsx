/**
 * Atelier Press — Grouped Editorial Workspace Navigation Rail.
 *
 * Renders a sticky left rail on desktop and a crisp wrapped strip on narrow
 * screens while preserving all 12 canonical `role="tab"`, `aria-selected`,
 * and `data-testid="tab-*"` attributes for accessibility and E2E tests.
 */

import { Icon } from '../../design-system/icons/Icon';
import { useI18n } from '../../i18n/I18nContext';
import { WORKSPACE_NAV_GROUPS, type WorkspaceTab } from './navigationConfig';

export interface WorkspaceSidebarNavProps {
  readonly activeTab: WorkspaceTab;
  readonly onSelectTab: (tab: WorkspaceTab) => void;
  readonly compareCount: number;
  readonly activeSubmissionCount: number;
}

export function WorkspaceSidebarNav({
  activeTab,
  onSelectTab,
  compareCount,
  activeSubmissionCount,
}: WorkspaceSidebarNavProps): React.ReactElement {
  const { t } = useI18n();

  return (
    <nav
      className="studio-nav workspace-tabs"
      aria-label="WaveHunter workspace sections"
      role="tablist"
      data-testid="workspace-sidebar-nav"
    >
      {WORKSPACE_NAV_GROUPS.map((group) => (
        <div key={group.id} className="studio-nav__group">
          <div className="studio-nav__group-label">{t(group.labelKey)}</div>
          <div className="studio-nav__items">
            {group.items.map((item) => {
              const isActive = activeTab === item.id;
              const badgeCount =
                item.id === 'compare'
                  ? compareCount
                  : item.id === 'tracker' && activeSubmissionCount > 0
                    ? activeSubmissionCount
                    : null;

              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`studio-nav__btn tab-btn ${isActive ? 'studio-nav__btn--active tab-btn--active' : ''}`}
                  onClick={() => onSelectTab(item.id)}
                  data-testid={`tab-${item.id}`}
                >
                  <Icon name={item.icon} size={15} className="studio-nav__icon" />
                  <span className="studio-nav__label">
                    {t(item.labelKey)}
                    {item.id === 'compare' ? ` (${compareCount})` : ''}
                  </span>
                  {badgeCount !== null && item.id !== 'compare' && (
                    <span className="studio-nav__count">{badgeCount}</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}
