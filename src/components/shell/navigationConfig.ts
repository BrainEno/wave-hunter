/**
 * Structured Studio Navigation Taxonomy for WaveHunter's 12 Workspaces.
 *
 * Groups the 12 tabs into four coherent literary publishing domains while
 * preserving every canonical tab ID and `data-testid="tab-*"` selector.
 */

import type { IconName } from '../../design-system/icons/types';
import type { MessageKey } from '../../i18n/messages';

export type WorkspaceTab =
  | 'discovery'
  | 'batch'
  | 'compare'
  | 'eligibility'
  | 'scheduler'
  | 'tracker'
  | 'rights'
  | 'preflight'
  | 'audit'
  | 'nodes'
  | 'translator'
  | 'conformance';

export type NavGroupId = 'discover' | 'submit' | 'rights' | 'trust';

export interface WorkspaceNavItem {
  readonly id: WorkspaceTab;
  readonly group: NavGroupId;
  readonly labelKey: MessageKey;
  readonly icon: IconName;
  readonly keywords: readonly string[];
}

export interface WorkspaceNavGroup {
  readonly id: NavGroupId;
  readonly labelKey: MessageKey;
  readonly items: readonly WorkspaceNavItem[];
}

export const WORKSPACE_NAV_GROUPS: readonly WorkspaceNavGroup[] = [
  {
    id: 'discover',
    labelKey: 'studio.navGroupDiscover',
    items: [
      {
        id: 'discovery',
        group: 'discover',
        labelKey: 'tab.discovery',
        icon: 'compass',
        keywords: ['catalog', 'magazines', 'journals', 'search', '发现', '目录', '刊物'],
      },
      {
        id: 'batch',
        group: 'discover',
        labelKey: 'tab.batch',
        icon: 'layers',
        keywords: ['batch', 'screen', 'filter', '批量', '初筛'],
      },
      {
        id: 'compare',
        group: 'discover',
        labelKey: 'tab.compare',
        icon: 'columns',
        keywords: ['compare', 'side-by-side', 'matrix', '对比', '比较'],
      },
    ],
  },
  {
    id: 'submit',
    labelKey: 'studio.navGroupSubmit',
    items: [
      {
        id: 'eligibility',
        group: 'submit',
        labelKey: 'tab.eligibility',
        icon: 'check-badge',
        keywords: ['eligibility', 'word count', 'rules', '资格', '字数'],
      },
      {
        id: 'scheduler',
        group: 'submit',
        labelKey: 'tab.scheduler',
        icon: 'calendar',
        keywords: ['schedule', 'budget', 'wave', 'plan', '排期', '预算'],
      },
      {
        id: 'tracker',
        group: 'submit',
        labelKey: 'tab.tracker',
        icon: 'bookmark',
        keywords: ['tracker', 'submissions', 'ics', 'conflicts', '追踪', '记录'],
      },
      {
        id: 'preflight',
        group: 'submit',
        labelKey: 'tab.preflight',
        icon: 'feather',
        keywords: ['preflight', 'cover letter', 'shunn', 'blind reading', '自检', '投稿信'],
      },
    ],
  },
  {
    id: 'rights',
    labelKey: 'studio.navGroupRights',
    items: [
      {
        id: 'rights',
        group: 'rights',
        labelKey: 'tab.rights',
        icon: 'scales',
        keywords: ['rights', 'contract', 'copyright', 'reversion', '版权', '合同'],
      },
      {
        id: 'translator',
        group: 'rights',
        labelKey: 'tab.translator',
        icon: 'translate',
        keywords: ['translate', 'agent', 'byok', 'chinese', '翻译', '双语'],
      },
    ],
  },
  {
    id: 'trust',
    labelKey: 'studio.navGroupTrust',
    items: [
      {
        id: 'audit',
        group: 'trust',
        labelKey: 'tab.audit',
        icon: 'shield-audit',
        keywords: ['audit', 'freshness', 'evidence', 'reverify', '审计', '证据'],
      },
      {
        id: 'nodes',
        group: 'trust',
        labelKey: 'tab.nodes',
        icon: 'network',
        keywords: ['nodes', 'publisher', 'interop', 'peer', '节点', '协议'],
      },
      {
        id: 'conformance',
        group: 'trust',
        labelKey: 'tab.conformance',
        icon: 'seal',
        keywords: ['conformance', 'profile 0.2', 'privacy', '合规', '隐私'],
      },
    ],
  },
] as const;

export const ALL_NAV_ITEMS: readonly WorkspaceNavItem[] = WORKSPACE_NAV_GROUPS.flatMap(
  (group) => group.items,
);
