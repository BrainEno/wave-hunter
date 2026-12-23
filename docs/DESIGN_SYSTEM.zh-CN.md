# WaveHunter 设计体系与视觉架构 — Atelier Press（印社手稿）

> **语言 / Language:** [English](DESIGN_SYSTEM.md) | **简体中文**

**Atelier Press（印社手稿）** 是 WaveHunter 专属的文学编辑级设计语言与模块化 UI 架构。设计灵感源自独立文学季刊、典藏纸本手稿与朱砂印章，将沉静高对比度的纸媒排版美学与确定性规则核验工具融为一体，同时保持 **100% CSP 合规**（零外部字体或图片 CDN 请求）。

---

## 1. 核心设计原则

1. **沉静的编辑级视觉层级**：衬线展示标题、利落无衬线界面正文与等宽数字（`tabular-nums`）各司其职，确保截稿日期、字数上限与审稿费用一目了然。
2. **证据优先的语义传达**：所有规则状态（`pass`、`fail`、`unknown`、`verified`、`stale`、`disputed`）均同时具备独立色阶、专属矢量图标与文字标签，绝不单纯依赖颜色区分。
3. **零外链 CSP 纯净度**：生产环境 CSP（`vite.config.ts`）强制执行 `font-src 'self'` 与 `img-src 'self' data:`。全部字体栈采用精选本地/系统衬线、无衬线、中日韩宋体/黑体与等宽字体组合；所有图标、徽标与数据图表均为纯内联 SVG。
4. **可编程 WCAG 2.1 合规校验**：三套主题的所有关键前景/背景色对均通过相对亮度（`relativeLuminance`）与对比度（`contrastRatio`）公式在自动化测试与实时「设计体系展厅」抽屉中双重核验。
5. **中英文双语对等（`EN` / `简体中文`）**：全部主题名称、快捷键提示、命令面板动作、图表标签与审计导出报告均原生支持中英文完整切换。

---

## 2. 分层模块化架构

```text
src/design-system/
├── tokens/
│   ├── palette.ts            # 颜料色阶 + WCAG 2.1 相对亮度与对比度计算引擎
│   ├── typography.ts         # CSP 安全双语字体栈与 7 阶编辑字号体系
│   ├── spacing.ts            # 基线韵律、圆角、层级、动效与容器宽度令牌
│   ├── themes.ts             # 三套通过 WCAG AA 校验的主题（素纸 / 墨夜 / 羊皮）
│   ├── exportTokens.ts       # W3C DTCG JSON、独立 CSS 变量与双语 WCAG Markdown 导出器
│   └── editorialAudit.ts     # 五大设计体系不变量与无障碍自动化审计器
├── theme/
│   ├── types.ts              # 主题、密度与动效偏好类型定义
│   ├── storage.ts            # 零类型强转的 localStorage 结构化恢复（wavehunter.designPrefs.v1）
│   └── ThemeContext.tsx      # ThemeProvider 与实时 DOM 属性/CSS 变量同步
├── icons/
│   ├── BrandMark.tsx         # 定制浪花×钢笔尖徽标、EditorialRule、FolioColophon
│   ├── NavigationIcons.tsx   # 16 枚文学与工作台导航图标
│   ├── StatusIcons.tsx       # 18 枚状态、版权、审计与操作图标
│   └── Icon.tsx              # 统一无障碍 <Icon name="..." /> 组件
├── primitives/               # Button、Card、Badge、MetricTile、SectionHeader、EmptyState、
│                             # Callout、Kbd、ProgressRing/ProgressBar、Drawer、Toast
├── charts/                   # 纯 SVG DonutChart、HorizontalBarChart、RadarScoreCard、
│                             # SparklineMetric、SubmissionCalendarHeatmap
└── patterns/                 # SegmentedControl、FilterChipBar、KeyValueList、
                              # EditorialStatBand、DeadlineTimelineStrip、StatusRibbon、
                              # PrintMonographHeader

src/components/
├── shell/                    # StudioMasthead、WorkspaceSidebarNav、StudioOverviewStrip、
│                             # CommandPalette（⌘K）、DesignSystemShowcaseDrawer、
│                             # ShortcutsModal、StudioFooter
└── discovery/                # CatalogViewToolbar、MagazineGridView、CatalogQuickTable、
                              # catalogViewLogic（快捷筛选预设与确定性排序）

src/styles/
├── tokens.css                # 核心 CSS 变量与 [data-theme] 主题映射
├── reset-typography.css      # 编辑级排版默认规则与等宽数字
├── layout-shell.css          # 工作室报头、侧边导航、命令面板与概览条样式
├── primitives.css            # 基础原子组件样式与舒适/紧凑密度适配
├── charts-showcase.css       # 纯 SVG 图表、迷你趋势图、热力图与设计展厅样式
├── patterns.css              # 组合型编辑模式样式
├── discovery-views.css       # 多视图发现画廊（分栏 / 刊物封面网格 / 速览表）样式
├── editorial-overrides.css   # 既有功能面板的纸媒视觉统一覆盖层
└── print.css                 # 出版级 @media print 黑白单行本打印排版
```

---

## 3. 三套主题与纸面亮度梯度

WaveHunter 内置三套经数学校验的主题表面，用户偏好持久化于本地浏览器 `wavehunter.designPrefs.v1`：

| 主题 ID | 主题名称 | 视觉气质 | 画布底色 | 主墨色 | 强调色 |
| --- | --- | --- | --- | --- | --- |
| `paper` | 印社素纸 / Atelier Paper | 温润棉质书纸，适合日间深度阅读 | `#F8F5EE` | `#1C1917` | `#B83B2A`（朱砂印红） |
| `ink` | 墨夜灯影 / Nocturne Ink | 低眩光玄墨暗色，适合夜间伏案核查 | `#141312` | `#F2EDE4` | `#E06B56`（暖丹朱） |
| `sepia` | 典藏羊皮 / Archival Sepia | 典藏古籍暖黄纸面，降低长时阅读疲劳 | `#F2E9D8` | `#2B2118` | `#9E3323`（深印泥） |

三套主题的所有核心文本配色对均满足 **WCAG 2.1 AA（≥ 4.5:1）**，并由 `contrast.test.ts` 与 `editorialAudit.test.ts` 持续守护。

---

## 4. 工作室交互体验与多视图画廊

- **工作室报头（StudioMasthead）**：集成定制钢笔浪花徽标、`⌘K` / `Ctrl+K` 快速跳转命令面板入口、三主题即时切换器、舒适/紧凑密度切换、设计体系展厅抽屉、快捷键面板与 `EN | 中文` 语言切换。
- **分组侧边导航**：将 12 个工作台标签归纳为 4 大文学投稿工作域（发现目录、评估与准备、追踪与版权、审计与 Agent），并完整保留既有 `data-testid="tab-*"`。
- **多视图发现画廊**：
  - **分栏视图（Split，默认）**：左侧目录列表 + 右侧官方证据详情检查器。
  - **刊物封面网格（Magazine）**：文学季刊式封面卡片，呈现期号编号、核心规则事实与标签。
  - **高密度速览表（Table）**：横向对比所有刊物的开放状态、截稿日、字数上限与费用。
  - **快捷筛选与排序**：一键筛选「仅看开放」「免审稿费开放」「允许一稿多投」「仅看已核验」，支持按刊名 A–Z、最早截稿与最高字数排序。
- **命令面板（`⌘K` / `Ctrl+K`）**：支持中英文关键词模糊直达 12 个标签页、全部 25+ 家出版物、主题切换、密度切换与语言切换。
- **设计令牌导出**：在设计体系展厅抽屉中可实时查看当前主题的 WCAG 2.1 对比度明细，并一键复制或下载 W3C DTCG JSON（`wavehunter-atelier-tokens/v1`）、独立 CSS 变量或双语 WCAG 审计 Markdown 报告。
- **单行本打印模式（`print.css`）**：打印或另存为 PDF 时自动隐藏导航与交互按钮，输出清晰的纸媒单行本排版。

---

## 5. 自动化验证覆盖

- **单元测试与不变量测试**：覆盖对比度校验、5 维设计体系审计、DTCG Token 导出、本地偏好安全恢复、无外链图标审计、基础原子组件、纯 SVG 图表与热力图、组合模式、命令面板与目录视图逻辑。
- **真实 Chromium 端到端测试**：`tests/browser/specs/design-system-ui.spec.ts` 端到端验证主题切换与刷新持久化、密度切换、命令面板跳转、设计展厅 WCAG 表与 Token 导出、多视图切换与快捷筛选，以及 **零 CSP 违规**。
