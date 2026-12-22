# WaveHunter Design System — Atelier Press

> **Language:** **English** | [简体中文](DESIGN_SYSTEM.zh-CN.md)

**Atelier Press** is WaveHunter's bespoke editorial design language and modular UI architecture. Inspired by fine-press literary quarterlies, archival manuscripts, and vermilion seal stamps, it pairs calm, high-contrast literary typography with deterministic verification tools—while maintaining **100% CSP compliance** (zero remote font or image CDNs).

---

## 1. Design Principles

1. **Calm Editorial Authority**: High-craft serif display headings paired with crisp geometric UI sans and tabular-figure monospace for dates, word counts, and fees.
2. **Evidence-First Clarity**: Every semantic status (`pass`, `fail`, `unknown`, `verified`, `stale`, `disputed`) uses both distinct pigment tokens and explicit iconography/labels—never color alone.
3. **Zero-CDN CSP Purity**: Production CSP (`vite.config.ts`) enforces `font-src 'self'` and `img-src 'self' data:`. All font stacks use curated local/system editorial serif, sans, CJK, and monospace stacks; all icons, crests, and charts are pure inline SVG.
4. **Programmatic WCAG 2.1 Compliance**: Every critical foreground/background color pair across all three themes is audited mathematically (`relativeLuminance` + `contrastRatio`) at test time and inside the live Design System Showcase Drawer.
5. **Bilingual Parity (`EN` / `简体中文`)**: Every design-system label, theme description, command-palette action, keyboard shortcut, and audit export ships with full English and Simplified Chinese parity.

---

## 2. Layered Architecture

```text
src/design-system/
├── tokens/
│   ├── palette.ts            # Pigment scales + WCAG 2.1 luminance & contrast math
│   ├── typography.ts         # CSP-safe bilingual font stacks & 7-step editorial scale
│   ├── spacing.ts            # Baseline rhythm, radii, z-index, motion, container widths
│   ├── themes.ts             # 3 verified themes (Paper / Ink / Sepia) + CSS variable emitter
│   ├── exportTokens.ts       # W3C DTCG JSON exporter, CSS block generator, WCAG MD reporter
│   └── editorialAudit.ts     # Programmatic 5-invariant architectural & WCAG auditor
├── theme/
│   ├── types.ts              # ThemeId, DensityMode, MotionPreference, DesignPreferences
│   ├── storage.ts            # Zero-cast structural localStorage recovery (wavehunter.designPrefs.v1)
│   └── ThemeContext.tsx      # React ThemeProvider + live DOM attribute & CSS var sync
├── icons/
│   ├── BrandMark.tsx         # Bespoke Wave + Fountain Nib crest, EditorialRule, FolioColophon
│   ├── NavigationIcons.tsx   # 16 literary & workspace navigation icons
│   ├── StatusIcons.tsx       # 18 status, rights, audit, and action icons
│   └── Icon.tsx              # Unified accessible <Icon name="..." /> component
├── primitives/               # Button, Card, Badge, MetricTile, SectionHeader, EmptyState,
│                             # Callout, Kbd, ProgressRing/ProgressBar, Drawer, Toast
├── charts/                   # Pure-SVG DonutChart, HorizontalBarChart, RadarScoreCard,
│                             # SparklineMetric, SubmissionCalendarHeatmap
└── patterns/                 # SegmentedControl, FilterChipBar, KeyValueList,
                              # EditorialStatBand, DeadlineTimelineStrip, StatusRibbon,
                              # PrintMonographHeader

src/components/
├── shell/                    # StudioMasthead, WorkspaceSidebarNav, StudioOverviewStrip,
│                             # CommandPalette (⌘K), DesignSystemShowcaseDrawer,
│                             # ShortcutsModal, StudioFooter
└── discovery/                # CatalogViewToolbar, MagazineGridView, CatalogQuickTable,
                              # catalogViewLogic (quick presets & deterministic sorts)

src/styles/
├── tokens.css                # Base CSS custom properties & [data-theme] bindings
├── reset-typography.css      # Editorial typography defaults & tabular numerals
├── layout-shell.css          # Studio masthead, sidebar, command palette, overview strip
├── primitives.css            # Primitive component styles + comfortable/compact density
├── charts-showcase.css       # Pure-SVG charts, sparklines, heatmap, showcase drawer
├── patterns.css              # Composite editorial pattern styles
├── discovery-views.css       # Multi-view gallery (Split / Magazine / Table) styles
├── editorial-overrides.css   # Harmonized editorial surfaces for legacy panels
└── print.css                 # Publication-grade @media print monochrome monograph layout
```

---

## 3. Themes & Surface Hierarchy

WaveHunter ships with three mathematically verified surfaces persisted locally in `wavehunter.designPrefs.v1`:

| Theme ID | Name (EN / ZH) | Character | Canvas Surface | Primary Ink | Accent |
| --- | --- | --- | --- | --- | --- |
| `paper` | Atelier Paper / 印社素纸 | Warm rag cotton paper for daylight reading | `#F8F5EE` | `#1C1917` | `#B83B2A` (Vermilion) |
| `ink` | Nocturne Ink / 墨夜灯影 | Low-glare obsidian ink for late-night drafting | `#141312` | `#F2EDE4` | `#E06B56` (Warm Cinnabar) |
| `sepia` | Archival Sepia / 典藏羊皮 | Archival folio parchment for long reading sessions | `#F2E9D8` | `#2B2118` | `#9E3323` (Deep Seal) |

All three themes satisfy **WCAG 2.1 AA (>= 4.5:1)** on every critical text pair, verified by `src/design-system/tokens/contrast.test.ts` and `src/design-system/tokens/editorialAudit.test.ts`.

---

## 4. Studio Navigation, Multi-View Discovery & Shortcuts

- **Studio Masthead**: BrandMark crest, `⌘K` / `Ctrl+K` Quick Jump Command Palette trigger, 3-theme surface switcher, Comfortable/Compact density toggle, Design System Showcase Drawer button, Keyboard Shortcuts modal trigger, and `EN | 中文` locale toggle.
- **Grouped Sidebar Navigation**: Organizes all 12 workspace tabs into 4 editorial domains (*Discover*, *Evaluate & Prepare*, *Track & Rights*, *Audit & Agent*) while preserving every legacy `data-testid="tab-*"`.
- **Multi-View Discovery Gallery**:
  - **Split View** (default): Master-detail catalog list and official evidence inspector.
  - **Magazine View**: Literary folio cover cards with issue numbering, key facts, and tags.
  - **Table View**: High-density scannable matrix for rapid market comparison.
  - **Quick Filter Chips**: `Open Only`, `Fee-Free Open`, `Sim-Sub OK`, `Verified Only`, plus deterministic sorting (`Default`, `Publisher A–Z`, `Soonest Deadline`, `Highest Word Cap`).
- **Command Palette (`⌘K` / `Ctrl+K`)**: Instant fuzzy jump across all 12 tabs, all 25+ catalog publishers (matching both English and localized Chinese names), theme switching, density toggling, and locale switching.
- **Design Token Export**: Inside the Design System Showcase Drawer, users can inspect live WCAG 2.1 contrast ratios and copy or download W3C DTCG JSON (`wavehunter-atelier-tokens/v1`), standalone CSS custom properties, or a bilingual WCAG Audit Markdown report.
- **Print Monograph Mode (`print.css`)**: Printing any dossier, rights matrix, or audit report automatically hides interactive chrome and formats the page as a crisp monochrome literary monograph.

---

## 5. Verification

- **Unit & Invariant Tests**: `contrast.test.ts`, `editorialAudit.test.ts`, `exportTokens.test.ts`, `storage.test.ts`, `icons.test.tsx`, `primitives.test.tsx`, `charts.test.tsx`, `calendarHeatmap.test.tsx`, `patterns.test.tsx`, `commandPalette.test.ts`, `catalogViewLogic.test.ts`.
- **Real Browser E2E Tests**: `tests/browser/specs/design-system-ui.spec.ts` verifies theme switching and reload persistence, density toggling, Command Palette navigation, Design System Showcase Drawer WCAG table & token export, Discovery Multi-View switching & quick filters, and **zero CSP violations**.
