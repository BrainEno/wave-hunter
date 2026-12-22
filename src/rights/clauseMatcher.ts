/**
 * 100% Offline Deterministic Contract & Rights Clause Scanner.
 *
 * Scans user-pasted public publisher rights guidelines or sample contract clauses
 * strictly inside the browser (zero network calls, zero storage writes) to surface
 * red flags, caution clauses, and author-friendly signals with bilingual guidance.
 *
 * Disclaimer: Informational publishing-literacy aid only, not formal legal advice.
 */

import { RIGHTS_TAXONOMY_BY_ID } from './taxonomy';
import type {
  PastedClauseHit,
  PastedClauseScanResult,
  RightsDimensionId,
  RightsRiskLevel,
} from './types';

interface ClauseRule {
  readonly dimensionId: RightsDimensionId;
  readonly severity: PastedClauseHit['severity'];
  readonly pattern: RegExp;
  readonly explanationEn: string;
  readonly explanationZh: string;
}

const CLAUSE_RULES: readonly ClauseRule[] = [
  {
    dimensionId: 'all_rights_or_wfh',
    severity: 'red_flag',
    pattern:
      /\b(?:all\s+rights(?!\s+revert)(?:\s+worldwide)?|work\s+made\s+for\s+hire|hereby\s+assigns?\s+(?:all\s+)?copyright|transfer(?:s|ring)?\s+full\s+copyright)\b/i,
    explanationEn:
      'Transfers ownership or all rights to the publisher; you may lose the right to reprint, collect, or translate your own work.',
    explanationZh: '要求转让全部权利或著作权归属出版商，你可能失去未来再版、结集和翻译权。',
  },
  {
    dimensionId: 'perpetual_exclusive',
    severity: 'red_flag',
    pattern:
      /\b(?:perpetual|irrevocable|permanent|in\s+perpetuity)\s+(?:worldwide\s+)?exclusive\b/i,
    explanationEn:
      'Perpetual exclusive language prevents you from republishing the piece anywhere else forever.',
    explanationZh: '永久独家或不可撤销独占条款将导致你终身无法在他处重新发表该作品。',
  },
  {
    dimensionId: 'moral_rights_waiver',
    severity: 'red_flag',
    pattern: /\bwaiv(?:e|es|ing|er\s+of)\s+(?:all\s+)?moral\s+rights\b/i,
    explanationEn:
      'Waiving moral rights can remove your legal protection over attribution and unauthorized alterations.',
    explanationZh: '放弃著作人身权可能削弱你的署名权与防止作品被擅自大幅删改的权利。',
  },
  {
    dimensionId: 'ai_training_clause',
    severity: 'red_flag',
    pattern:
      /\b(?:right\s+to\s+(?:use|sublicense|license)\s+(?:the\s+work\s+)?for\s+(?:AI|artificial\s+intelligence|machine\s+learning)\s+training|sublicense\s+for\s+LLM\s+training)\b/i,
    explanationEn:
      'Grants the publisher permission to use or sublicense your work for AI/LLM training.',
    explanationZh: '授予出版商将你的作品用于或再许可用于 AI / 大模型训练的权利。',
  },
  {
    dimensionId: 'exclusivity_window',
    severity: 'caution',
    pattern:
      /\b(?:exclusiv(?:e|ity)\s+(?:for|period\s+of)\s+(?:12|18|24|36)\s+months|exclusiv(?:e|ity)\s+(?:for|of)\s+(?:one|two|three)\s+years?|exclusiv(?:e|ity)\s+until\s+publication)\b/i,
    explanationEn:
      'Long or open-ended exclusivity window (e.g. "until publication" without a drop-dead date, or >= 12 months). Ask for a clear cap.',
    explanationZh: '独占期较长（如 12 个月以上）或缺少最晚出版截止日，建议要求写明明确上限。',
  },
  {
    dimensionId: 'reprint_anthology',
    severity: 'caution',
    pattern: /\b(?:antholog(?:y|ies)|best[- ]of\s+collection|reprint\s+option)\b/i,
    explanationEn:
      'Includes an anthology or reprint option; confirm it is non-exclusive and clarify compensation.',
    explanationZh: '包含选集或再版选项，请确认是否为非独家并明确稿费/样书安排。',
  },
  {
    dimensionId: 'audio_podcast',
    severity: 'caution',
    pattern:
      /\b(?:audio|podcast|dramatic|adaptation)(?:\s+(?:podcast|recording|broadcast|performance|streaming))*\s+rights?\b/i,
    explanationEn:
      'Subsidiary audio, podcast, or adaptation rights are requested; verify non-exclusivity and reversion.',
    explanationZh: '涉及有声、播客或改编等衍生权利，请核实是否为非独家及回归期限。',
  },
  {
    dimensionId: 'translation_rights',
    severity: 'caution',
    pattern:
      /\b(?:all\s+languages|(?:worldwide\s+|foreign[- ]language\s+)?translation\s+rights?|foreign[- ]language\s+rights?)\b/i,
    explanationEn:
      'Requests foreign-language or translation rights — especially important for Chinese/bilingual writers to narrow to English only.',
    explanationZh: '请求多语种或翻译权——中文/双语写作者应重点协商限定为仅限英语版本。',
  },
  {
    dimensionId: 'ai_training_clause',
    severity: 'friendly',
    pattern:
      /\b(?:will\s+not|shall\s+not|does\s+not|never)\s+(?:use|license|sublicense|sell)(?:\s+or\s+(?:use|license|sublicense))?(?:\s+the\s+work)?\s+for\s+(?:generative\s+)?(?:AI|artificial\s+intelligence|LLM|machine\s+learning)\s+training\b/i,
    explanationEn: 'Explicitly prohibits using or licensing the work for AI/LLM training.',
    explanationZh: '明确承诺不将作品用于或授权用于 AI / 大模型训练。',
  },
  {
    dimensionId: 'copyright_retention',
    severity: 'friendly',
    pattern:
      /\b(?:author\s+retains\s+(?:full\s+)?copyright|copyright\s+(?:remains|reverts|stays)\s+with\s+(?:the\s+)?author)\b/i,
    explanationEn: 'Explicitly confirms the author retains copyright.',
    explanationZh: '明确确认著作权归作者本人保留。',
  },
  {
    dimensionId: 'first_serial_scope',
    severity: 'friendly',
    pattern:
      /\b(?:first\s+(?:north\s+american\s+)?(?:world\s+)?(?:english[- ]language\s+)?(?:print\s+and\s+)?(?:electronic\s+)?serial\s+rights?|FNASR)\b/i,
    explanationEn: 'Standard limited first serial publication license.',
    explanationZh: '规范的有限首发许可（First Serial Rights）。',
  },
  {
    dimensionId: 'reversion_on_publication',
    severity: 'friendly',
    pattern:
      /\b(?:rights?\s+revert(?:s|ing)?\s+(?:automatically\s+)?(?:to\s+the\s+author|upon\s+publication)|reversion\s+(?:of\s+rights?\s+)?(?:to\s+the\s+author|upon\s+publication))\b/i,
    explanationEn: 'Explicit automatic reversion of rights back to the author.',
    explanationZh: '写明了权利自动回归作者的条款。',
  },
  {
    dimensionId: 'archival_electronic',
    severity: 'friendly',
    pattern: /\bnon[- ]exclusive\s+(?:online\s+|electronic\s+)?archiv(?:e|al)\b/i,
    explanationEn: 'Non-exclusive archival license allows future reprints without conflict.',
    explanationZh: '非独家线上归档权，不影响后续再版与结集。',
  },
];

/** Scan user-pasted public publisher rights/contract text strictly locally (zero network calls). */
export function scanPastedRightsClauses(rawText: string): PastedClauseScanResult {
  const trimmed = rawText.trim();
  const redFlags: PastedClauseHit[] = [];
  const cautions: PastedClauseHit[] = [];
  const friendlySignals: PastedClauseHit[] = [];

  if (trimmed.length === 0) {
    return {
      overallRisk: 'unknown_unverified',
      scannedCharCount: 0,
      redFlags: [],
      cautions: [],
      friendlySignals: [],
      summaryEn:
        'Paste public publisher rights guidelines or sample contract clauses to scan locally.',
      summaryZh: '请粘贴公开的出版商版权条款或样板合同片段以在本地离线扫描。',
    };
  }

  for (const rule of CLAUSE_RULES) {
    const match = rule.pattern.exec(trimmed);
    if (match === null) continue;
    const spec = RIGHTS_TAXONOMY_BY_ID.get(rule.dimensionId)!;
    const hit: PastedClauseHit = {
      dimensionId: rule.dimensionId,
      severity: rule.severity,
      labelEn: spec.labelEn,
      labelZh: spec.labelZh,
      matchedText: match[0].trim(),
      explanationEn: rule.explanationEn,
      explanationZh: rule.explanationZh,
      questionToAskEn: spec.questionToAskEn,
      questionToAskZh: spec.questionToAskZh,
    };

    if (rule.severity === 'red_flag') {
      redFlags.push(hit);
    } else if (rule.severity === 'caution') {
      cautions.push(hit);
    } else {
      friendlySignals.push(hit);
    }
  }

  let overallRisk: RightsRiskLevel;
  if (redFlags.length > 0) {
    overallRisk = 'high_caution';
  } else if (cautions.length > 0) {
    overallRisk = 'standard_caution';
  } else if (friendlySignals.length > 0) {
    overallRisk = 'author_friendly';
  } else {
    overallRisk = 'unknown_unverified';
  }

  const summaryEn =
    overallRisk === 'high_caution'
      ? `Detected ${redFlags.length} red-flag clause(s). Negotiate or consult publishing guidance before signing.`
      : overallRisk === 'standard_caution'
        ? `No red flags matched, but ${cautions.length} caution clause(s) warrant clarification with the editor.`
        : overallRisk === 'author_friendly'
          ? `Detected ${friendlySignals.length} author-friendly signal(s) and zero red flags in the pasted excerpt.`
          : 'No recognizable standard rights clauses matched — verify the full official contract directly.';

  const summaryZh =
    overallRisk === 'high_caution'
      ? `检测到 ${redFlags.length} 项高危版权红旗条款，建议签约前与编辑协商修改或谨慎评估。`
      : overallRisk === 'standard_caution'
        ? `未发现高危红旗，但检测到 ${cautions.length} 项需重点确认的条款，建议提前向编辑核实。`
        : overallRisk === 'author_friendly'
          ? `粘贴文本中检测到 ${friendlySignals.length} 项作者友好信号，未匹配到高危红旗条款。`
          : '未匹配到常见标准版权条款，请直接核对完整官方合同原文。';

  return {
    overallRisk,
    scannedCharCount: trimmed.length,
    redFlags,
    cautions,
    friendlySignals,
    summaryEn,
    summaryZh,
  };
}
