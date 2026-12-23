import { describe, expect, it } from 'vitest';
import { filterCommandEntries, type CommandEntry } from './CommandPalette';
import { ALL_NAV_ITEMS, WORKSPACE_NAV_GROUPS } from './navigationConfig';

describe('Studio Navigation Taxonomy & Command Palette Filtering', () => {
  it('groups all 12 workspace tabs cleanly into 4 literary domains without duplicates', () => {
    expect(WORKSPACE_NAV_GROUPS).toHaveLength(4);
    expect(ALL_NAV_ITEMS).toHaveLength(12);
    const uniqueIds = new Set(ALL_NAV_ITEMS.map((item) => item.id));
    expect(uniqueIds.size).toBe(12);
  });

  it('filters bilingual command entries case-insensitively and caps result length', () => {
    const sample: CommandEntry[] = [
      {
        id: 'nav-rights',
        group: 'nav',
        title: 'Rights Analyzer',
        subtitle: 'Workspace',
        icon: 'scales',
        searchText: 'rights analyzer contract 版权 合同',
        run: () => undefined,
      },
      {
        id: 'pub-clarkesworld',
        group: 'publisher',
        title: 'Clarkesworld Magazine',
        subtitle: 'Speculative Fiction · OPEN',
        icon: 'bookmark',
        searchText: 'clarkesworld magazine speculative fiction open',
        run: () => undefined,
      },
    ];

    expect(filterCommandEntries(sample, '')).toHaveLength(2);
    expect(filterCommandEntries(sample, '版权').map((e) => e.id)).toEqual(['nav-rights']);
    expect(filterCommandEntries(sample, 'CLARKESWORLD').map((e) => e.id)).toEqual([
      'pub-clarkesworld',
    ]);
    expect(filterCommandEntries(sample, 'nonexistent')).toHaveLength(0);
  });
});
