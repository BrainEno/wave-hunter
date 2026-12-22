/**
 * Authoritative literary publishing rights taxonomy (EN / 简体中文).
 *
 * Grounded in standard English-language literary magazine and speculative fiction
 * publishing practices (e.g. SFWA / Authors Guild norms). Provides plain-language
 * bilingual explanations and concrete questions to ask editors before signing.
 */

import type { RightsDimensionId, RightsDimensionSpec } from './types';

export const RIGHTS_TAXONOMY: readonly RightsDimensionSpec[] = [
  {
    id: 'copyright_retention',
    labelEn: 'Copyright Retention',
    labelZh: '作者保留完整著作权',
    summaryEn:
      'Standard literary journals acquire a limited license while the author retains full copyright.',
    summaryZh: '规范的文学期刊仅获取有限首发/刊载许可，作品完整著作权始终归作者本人所有。',
    questionToAskEn: 'Please confirm that I retain full copyright to the work.',
    questionToAskZh: '请确认作品的完整著作权仍归作者本人所有。',
  },
  {
    id: 'first_serial_scope',
    labelEn: 'First Serial / Regional Scope',
    labelZh: '首发权与地域范围',
    summaryEn:
      'First Serial Rights (FNASR / First World English) grant the publisher the right to publish the work first in a defined territory and language.',
    summaryZh:
      '首发权（如北美首发权 FNASR 或全球英语首发权）仅授权刊物在约定地域和语种内首次刊发。',
    questionToAskEn:
      'Is this grant limited to First North American Serial Rights or First World English Rights?',
    questionToAskZh: '本次授权是仅限北美首发权（FNASR），还是全球英语首发权？',
  },
  {
    id: 'exclusivity_window',
    labelEn: 'Exclusivity Window',
    labelZh: '独家刊载独占期',
    summaryEn:
      'Period after publication during which you cannot publish reprints elsewhere. Standard magazine windows are 30 to 180 days (up to 1 year).',
    summaryZh:
      '发表后作者不得将作品授权他处转载的期限。文学杂志常见独占期为 30–180 天（最长一般不超过 1 年）。',
    questionToAskEn: 'When exactly does the exclusivity period begin and end?',
    questionToAskZh: '独占期的起算日（录用日还是正式刊发日）与截止日具体是什么时候？',
  },
  {
    id: 'reversion_on_publication',
    labelEn: 'Automatic Rights Reversion',
    labelZh: '版权自动回归条款',
    summaryEn:
      'Rights revert automatically to the author upon publication or after a fixed exclusivity window.',
    summaryZh: '作品刊发后或在固定独占期届满后，所有权利自动回归作者。',
    questionToAskEn:
      'Do all rights revert automatically upon publication or at the end of a fixed window?',
    questionToAskZh: '作品刊发后或在固定期限届满后，权利是否自动回归作者？',
  },
  {
    id: 'archival_electronic',
    labelEn: 'Online Archive / Electronic Rights',
    labelZh: '网站归档与电子刊载权',
    summaryEn:
      'Most online journals ask for non-exclusive archival rights to keep the published issue online.',
    summaryZh: '多数线上文学期刊会请求非独家网站归档权，以便长期保留已发表期号。',
    questionToAskEn: 'Are online archival rights strictly non-exclusive after the initial window?',
    questionToAskZh: '独占期结束后，网站归档权是否为严格非独家授权？',
  },
  {
    id: 'reprint_anthology',
    labelEn: 'Anthology / Best-Of Reprint Option',
    labelZh: '选集/年选再版权',
    summaryEn:
      'Some journals reserve a non-exclusive option to include the piece in a print or annual anthology.',
    summaryZh: '部分期刊会保留非独家选集收录权（如年度精选集），通常应明确是否另付稿酬。',
    questionToAskEn:
      'Is any anthology reprint right non-exclusive, and does it carry additional payment or contributor copies?',
    questionToAskZh: '选集收录权是否为非独家？若入选是否另行支付稿费或赠书？',
  },
  {
    id: 'audio_podcast',
    labelEn: 'Audio / Podcast Rights',
    labelZh: '有声/播客改编权',
    summaryEn:
      'Speculative and literary magazines often produce podcast readings; confirm whether audio rights are exclusive or non-exclusive.',
    summaryZh: '许多英语科幻与文学刊物配有播客朗读；需确认有声权是独家还是非独家、有无期限。',
    questionToAskEn:
      'Are audio/podcast rights non-exclusive, and do they revert with print rights?',
    questionToAskZh: '有声/播客权是否为非独家，且与文本权利同步回归？',
  },
  {
    id: 'translation_rights',
    labelEn: 'Translation Rights Retention',
    labelZh: '翻译权归属（对非英语母语作者关键）',
    summaryEn:
      'Crucial for bilingual writers: ensure English-only publication does not tie up your right to publish a Chinese or other-language version.',
    summaryZh: '对中文/双语写作者尤为关键：需确认英文首发不限制你自行发表中文或其他语种版本。',
    questionToAskEn:
      'Does this agreement apply only to English-language publication, leaving all non-English translation rights with the author?',
    questionToAskZh: '该协议是否仅限英语版本，作者保留全部非英语（含中文）翻译与发表权？',
  },
  {
    id: 'all_rights_or_wfh',
    labelEn: 'All Rights / Work-for-Hire (Red Flag)',
    labelZh: '买断全部权利 / 职务作品条款（高危红旗）',
    summaryEn:
      'Asking for "all rights", "copyright assignment", or "work made for hire" permanently strips the author of future reprints, collections, and translations.',
    summaryZh:
      '要求“全部权利（All Rights）”“著作权转让”或“雇佣作品（Work Made for Hire）”会永久剥夺作者未来的再版、结集和翻译权。',
    questionToAskEn:
      'Can this clause be amended from All Rights / copyright assignment to First Serial Rights with author copyright retention?',
    questionToAskZh: '能否将“全部权利/著作权转让”修改为有限首发权并由作者保留著作权？',
  },
  {
    id: 'perpetual_exclusive',
    labelEn: 'Perpetual / Irrevocable Exclusive Rights (Red Flag)',
    labelZh: '永久独家/不可撤销独占权（高危红旗）',
    summaryEn:
      'Perpetual or irrevocable exclusivity prevents you from ever reprinting your work in your own book or another anthology.',
    summaryZh: '永久性或不可撤销的独家权利会阻止你未来在个人作品集或他处重新发表该作品。',
    questionToAskEn:
      'Can the perpetual exclusive grant be changed to a fixed exclusivity window followed by non-exclusive archival rights?',
    questionToAskZh: '能否将永久独家条款改为固定独占期 + 期满后非独家归档权？',
  },
  {
    id: 'moral_rights_waiver',
    labelEn: 'Moral Rights Waiver (Red Flag)',
    labelZh: '放弃著作人身权/署名权（高危红旗）',
    summaryEn:
      'Waiving moral rights can permit unapproved edits or publication without attribution.',
    summaryZh: '放弃著作人身权（Moral Rights）可能导致作品被擅自大幅修改或隐去署名。',
    questionToAskEn:
      'Can the moral-rights waiver be removed so attribution and editorial approval are preserved?',
    questionToAskZh: '能否删除放弃著作人身权条款，保留作者署名权与终稿确认权？',
  },
  {
    id: 'ai_training_clause',
    labelEn: 'AI Training / Text & Data Mining Clause',
    labelZh: 'AI 训练与数据挖掘条款',
    summaryEn:
      'Check whether the publisher protects your work against third-party AI training or asks for broad AI/ML sublicensing rights.',
    summaryZh: '需核查出版商是否禁止第三方 AI 训练抓取，或是否要求宽泛的 AI/机器学习再许可权。',
    questionToAskEn:
      'Does the publisher prohibit sublicensing my work for generative AI training without separate written consent?',
    questionToAskZh: '出版商是否承诺未经单独书面同意，不会将作品再许可用于生成式 AI 训练？',
  },
];

export const RIGHTS_TAXONOMY_BY_ID: ReadonlyMap<RightsDimensionId, RightsDimensionSpec> = new Map(
  RIGHTS_TAXONOMY.map((spec) => [spec.id, spec]),
);
