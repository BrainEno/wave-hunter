/**
 * Atelier Press — Bilingual Literary Publishing Glossary
 *
 * Offline reference lexicon for independent and non-English writers targeting
 * English-language literary magazines. Covers rights acronyms, submission
 * etiquette, and WaveHunter's tri-state verification terminology.
 */

export interface LiteraryGlossaryEntry {
  readonly id: string;
  readonly termEn: string;
  readonly termZh: string;
  readonly category: 'rights' | 'submission' | 'verification';
  readonly definitionEn: string;
  readonly definitionZh: string;
  readonly practicalTipEn: string;
  readonly practicalTipZh: string;
}

export const LITERARY_GLOSSARY: readonly LiteraryGlossaryEntry[] = [
  {
    id: 'fnasr',
    termEn: 'First North American Serial Rights (FNASR)',
    termZh: '北美首次连载/发表权（FNASR）',
    category: 'rights',
    definitionEn:
      'Grants the magazine the right to publish your piece first in North America (print and/or online). Full copyright reverts to you immediately upon publication or after a brief exclusivity window.',
    definitionZh:
      '授权刊物在北美地区首次发表你的作品（纸质或线上）。发表后或短暂独家期届满后，全部著作权归还作者本人。',
    practicalTipEn:
      'This is the gold standard for literary journals. Avoid contracts demanding "All Rights" or perpetual exclusivity.',
    practicalTipZh:
      '这是英美文学期刊最常见、对作者最友好的标准条款；若遇到要求「全部版权（All Rights）」或永久独家的条款请谨慎评估。',
  },
  {
    id: 'first-world-english',
    termEn: 'First World English-Language Rights',
    termZh: '全球首次英语发表权',
    category: 'rights',
    definitionEn:
      'Grants the publisher the right to be the first to publish the work in English anywhere in the world, while leaving non-English translation rights with the author.',
    definitionZh:
      '授权出版方在全球范围内首次以英语发表该作品，但非英语语种的翻译权仍完全保留在作者手中。',
    practicalTipEn:
      'Especially helpful for bilingual writers who wish to publish a Chinese original or translation separately.',
    practicalTipZh: '对双语写作者非常友好，你仍可合法安排中文或其他语种版本的独立发表。',
  },
  {
    id: 'simultaneous-submissions',
    termEn: 'Simultaneous Submissions (Sim-Subs)',
    termZh: '一稿多投（Simultaneous Submissions）',
    category: 'submission',
    definitionEn:
      'Submitting the same manuscript to multiple literary magazines at the same time. Widely accepted in English literary publishing provided you withdraw immediately upon acceptance elsewhere.',
    definitionZh:
      '将同一篇手稿同时投递给多家文学刊物。英美文学界普遍允许一稿多投，但前提是一旦被某家录用，必须立刻通知其他刊物撤稿。',
    practicalTipEn:
      'Always mention in your cover letter that the piece is a simultaneous submission, and use WaveHunter Tracker to avoid violating no-sim-sub markets.',
    practicalTipZh:
      '附信（Cover Letter）中应坦诚注明此稿为一稿多投，并用 WaveHunter 追踪器防止误投禁止一稿多投的刊物。',
  },
  {
    id: 'blind-reading',
    termEn: 'Blind / Anonymous Reading',
    termZh: '匿名审稿（Blind Reading）',
    category: 'submission',
    definitionEn:
      'Editors evaluate the manuscript without seeing the author’s name, email, or identifying details inside the document body, headers, footers, or file name.',
    definitionZh: '编辑在审读时不得看到作者姓名、邮箱、页眉页脚或文件名中的任何个人身份信息。',
    practicalTipEn:
      'Run WaveHunter’s local Blind-Reading Scrub before exporting your .docx or .pdf to catch stray headers and bios.',
    practicalTipZh:
      '导出投稿文件前，建议使用 WaveHunter 本地「匿名审稿防泄密检查」排查页眉、签名与简介残留。',
  },
  {
    id: 'previously-published',
    termEn: 'Previously Published / Reprints',
    termZh: '已发表作品 / 转载稿（Reprints）',
    category: 'submission',
    definitionEn:
      'Most literary magazines treat personal blogs, social media threads, Substack newsletters, and self-published chapbooks as "previously published".',
    definitionZh:
      '绝大多数英美文学期刊将个人博客、社交媒体长文、Substack 通讯及自出版诗集均视为「已发表作品」。',
    practicalTipEn:
      'If a piece has appeared publicly online, only submit to markets whose official guidelines explicitly allow reprints.',
    practicalTipZh:
      '若作品曾在公开网络平台发布，请仅投递官方征稿指南明确接受转载稿（Reprints）的刊物。',
  },
  {
    id: 'tri-state-unknown',
    termEn: 'Tri-State Eligibility (Pass / Fail / Unknown)',
    termZh: '三值资格核查（通过 / 不符合 / 未知）',
    category: 'verification',
    definitionEn:
      'WaveHunter never guesses missing rules. When official publisher guidelines are silent, stale, or disputed, the engine outputs "unknown" rather than assuming permission.',
    definitionZh:
      'WaveHunter 绝不猜测缺失规则。当官方指南未说明、证据已过期或存在争议时，引擎严格输出「未知（unknown）」而非默认允许。',
    practicalTipEn:
      'Always click the official source URL to verify any "unknown" dimension before paying a reading fee.',
    practicalTipZh: '在支付任何审稿费之前，请务必点击官方原链接核实所有标为「未知」的维度。',
  },
  {
    id: 'reading-fee',
    termEn: 'Reading Fee / Submission Fee',
    termZh: '审稿费 / 投稿费（Reading Fee）',
    category: 'submission',
    definitionEn:
      'A small fee (typically $2–$5 for Submittable upkeep, or $15–$30 for contests) charged by some independent journals to fund editorial operations and prize pools.',
    definitionZh:
      '部分独立期刊为覆盖投稿平台（如 Submittable）成本或竞赛奖金而收取的费用（常规约 2–5 美元，竞赛约 15–30 美元）。',
    practicalTipEn:
      'Use the "Fee-Free Open" quick filter in WaveHunter Discovery to prioritize verified $0 markets first.',
    practicalTipZh:
      '可在 WaveHunter 发现页一键开启「免审稿费开放」快捷筛选，优先投递官方确认 0 费用的优质刊物。',
  },
  {
    id: 'evidence-freshness',
    termEn: 'Evidence Freshness Lifecycle',
    termZh: '官方证据时效生命周期',
    category: 'verification',
    definitionEn:
      'Every catalog rule carries a retrieval timestamp and verbatim excerpt from the official publisher page, moving deterministically through verified, needs_review, stale, and disputed states.',
    definitionZh:
      '每条目录规则均附官方页面的抓取时间戳与原文摘录，按确定性状态机在「已核验 / 待复核 / 已过期 / 存在争议」间流转。',
    practicalTipEn:
      'Use the Catalog Audit tab to re-verify stale records and export deterministic catalog update proposals.',
    practicalTipZh: '可在「目录审计」标签页复核过期记录，并导出确定性的目录更新提案。',
  },
] as const;

export interface EditorialGlossaryListProps {
  readonly locale: 'en' | 'zh-CN';
  readonly category?: LiteraryGlossaryEntry['category'] | 'all';
  readonly testId?: string;
}

export function EditorialGlossaryList({
  locale,
  category = 'all',
  testId = 'editorial-glossary-list',
}: EditorialGlossaryListProps): React.ReactElement {
  const isZh = locale === 'zh-CN';
  const items =
    category === 'all'
      ? LITERARY_GLOSSARY
      : LITERARY_GLOSSARY.filter((entry) => entry.category === category);

  return (
    <dl className="ds-glossary" data-testid={testId}>
      {items.map((entry) => (
        <div key={entry.id} className="ds-glossary__item" data-testid={`glossary-item-${entry.id}`}>
          <dt className="ds-glossary__term">
            <strong>{isZh ? entry.termZh : entry.termEn}</strong>
            <span className="ds-glossary__alt">{isZh ? entry.termEn : entry.termZh}</span>
          </dt>
          <dd className="ds-glossary__def">
            <p>{isZh ? entry.definitionZh : entry.definitionEn}</p>
            <p className="ds-glossary__tip">
              <strong>{isZh ? '实务建议：' : 'Editorial Note: '}</strong>
              {isZh ? entry.practicalTipZh : entry.practicalTipEn}
            </p>
          </dd>
        </div>
      ))}
    </dl>
  );
}
