/**
 * Atelier Press — Bilingual Editorial Typography Scale.
 *
 * CSP-safe (zero external font CDNs): pairs refined system/local serif stacks
 * for literary display titles (Iowan Old Style / Palatino / Baskerville / Songti SC)
 * with geometric UI sans (SF Pro / PingFang SC / Segoe UI) and tabular monospace
 * for word counts, fees, deadlines, and cryptographic fingerprints.
 */

export interface TypeScaleStep {
  readonly id: string;
  readonly labelEn: string;
  readonly labelZh: string;
  readonly fontFamily: 'serif' | 'sans' | 'mono';
  readonly sizeRem: string;
  readonly lineHeight: string;
  readonly letterSpacing: string;
  readonly weight: number;
  readonly usageEn: string;
  readonly usageZh: string;
}

export const FONT_FAMILIES = {
  serif:
    "'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Baskerville, 'Songti SC', 'STSong', 'Noto Serif CJK SC', Georgia, serif",
  sans: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
  mono: "'SF Mono', 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
} as const;

export const TYPE_SCALE: readonly TypeScaleStep[] = [
  {
    id: 'display-masthead',
    labelEn: 'Masthead Display',
    labelZh: '报头标题',
    fontFamily: 'serif',
    sizeRem: '2.05rem',
    lineHeight: '1.12',
    letterSpacing: '-0.025em',
    weight: 700,
    usageEn: 'Brand wordmark and primary studio header.',
    usageZh: '品牌报头与主工作台标题。',
  },
  {
    id: 'heading-section',
    labelEn: 'Editorial Section Heading',
    labelZh: '专栏主标题',
    fontFamily: 'serif',
    sizeRem: '1.45rem',
    lineHeight: '1.22',
    letterSpacing: '-0.018em',
    weight: 700,
    usageEn: 'Workspace panel titles and magazine detail headers.',
    usageZh: '各功能面板主标题与刊物详情页头。',
  },
  {
    id: 'heading-card',
    labelEn: 'Card & Module Title',
    labelZh: '卡片与模块标题',
    fontFamily: 'serif',
    sizeRem: '1.12rem',
    lineHeight: '1.3',
    letterSpacing: '-0.01em',
    weight: 600,
    usageEn: 'Publisher card titles and subpanel headings.',
    usageZh: '刊物卡片名称与子模块标题。',
  },
  {
    id: 'eyebrow-folio',
    labelEn: 'Folio Eyebrow / Kicker',
    labelZh: '眉题 / 版式标签',
    fontFamily: 'sans',
    sizeRem: '0.72rem',
    lineHeight: '1.2',
    letterSpacing: '0.11em',
    weight: 700,
    usageEn: 'Uppercase editorial section kickers and navigation group labels.',
    usageZh: '大写专栏眉题、导航分组与元数据标签。',
  },
  {
    id: 'body-primary',
    labelEn: 'Primary Body Copy',
    labelZh: '正文与说明',
    fontFamily: 'sans',
    sizeRem: '0.92rem',
    lineHeight: '1.62',
    letterSpacing: '0',
    weight: 400,
    usageEn: 'Guidelines summaries, clauses, and workflow prose.',
    usageZh: '征稿摘要、版权条款说明与流程引导文案。',
  },
  {
    id: 'body-secondary',
    labelEn: 'Secondary & Caption',
    labelZh: '辅助与注释',
    fontFamily: 'sans',
    sizeRem: '0.82rem',
    lineHeight: '1.5',
    letterSpacing: '0.005em',
    weight: 400,
    usageEn: 'Evidence citations, timestamps, and subtle hints.',
    usageZh: '证据引文、核验时间戳与操作提示。',
  },
  {
    id: 'metric-tabular',
    labelEn: 'Tabular Data & Code',
    labelZh: '等宽数据与指标',
    fontFamily: 'mono',
    sizeRem: '0.85rem',
    lineHeight: '1.4',
    letterSpacing: '-0.01em',
    weight: 600,
    usageEn: 'Word counts, reading fees, deadlines, scores, and fingerprints.',
    usageZh: '字数统计、审稿费、截稿倒计时、适配分与来源指纹。',
  },
] as const;
