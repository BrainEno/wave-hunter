/**
 * Deterministic Opportunity Rights Risk Analyzer & Multi-Market Comparison Matrix.
 *
 * Inspects ONLY canonical Opportunity fields (`rightsSummary`, `aiPolicy`, and
 * verbatim `evidence` excerpts). Unstated rights dimensions are explicitly
 * flagged as `unstated` — never silently treated as author-friendly.
 */

import type { Opportunity } from '../domain/opportunity';
import { RIGHTS_TAXONOMY, RIGHTS_TAXONOMY_BY_ID } from './taxonomy';
import type {
  RightsClauseFinding,
  RightsComparisonRow,
  RightsDimensionId,
  RightsRiskLevel,
  RightsRiskReport,
} from './types';

function collectRightsEvidenceText(opportunity: Opportunity): {
  readonly combinedText: string;
  readonly rightsSourceIds: readonly string[];
} {
  const parts: string[] = [];
  const sourceIds: string[] = [];

  if (opportunity.rightsSummary.trim().length > 0) {
    parts.push(opportunity.rightsSummary);
  }
  if (
    opportunity.aiPolicy.summary !== undefined &&
    opportunity.aiPolicy.summary.trim().length > 0
  ) {
    parts.push(opportunity.aiPolicy.summary);
  }

  for (const ev of opportunity.evidence) {
    const relevant =
      ev.claimFields.includes('rights') ||
      ev.claimFields.includes('rightsSummary') ||
      ev.claimFields.includes('aiPolicy');
    if (relevant) {
      sourceIds.push(ev.sourceId);
      if (ev.excerpt !== undefined) {
        parts.push(ev.excerpt);
      }
    }
  }

  return {
    combinedText: parts.join('\n'),
    rightsSourceIds: sourceIds,
  };
}

function matchSnippet(text: string, pattern: RegExp): string | undefined {
  const match = pattern.exec(text);
  return match?.[0]?.trim();
}

function extractExclusivityWindow(text: string): string | null {
  const patterns = [
    /\b(\d+\s*(?:-|\s*to\s*)?\d*\s*(?:day|days|month|months|year|years))\s+(?:exclusiv(?:e|ity)|period|window)\b/i,
    /\bexclusiv(?:e|ity)\s+(?:for|of|period\s+of)\s+(\d+\s*(?:day|days|month|months|year|years))\b/i,
    /\b(six\s+months|three\s+months|ninety\s+days|one\s+year|twelve\s+months)\s+(?:exclusiv|after\s+publication)\b/i,
  ];
  for (const re of patterns) {
    const m = re.exec(text);
    if (m?.[1] !== undefined) return m[1].trim();
  }
  return null;
}

/** Deterministically analyze a single Opportunity's rights posture with evidence traceability. */
export function analyzeOpportunityRights(opportunity: Opportunity): RightsRiskReport {
  const { combinedText, rightsSourceIds } = collectRightsEvidenceText(opportunity);
  const findings: RightsClauseFinding[] = [];
  const detectedIds = new Set<RightsDimensionId>();

  const pushFinding = (
    dimensionId: RightsDimensionId,
    status: RightsClauseFinding['status'],
    matchedSnippet: string | undefined,
    explanationEn: string,
    explanationZh: string,
  ): void => {
    const spec = RIGHTS_TAXONOMY_BY_ID.get(dimensionId)!;
    detectedIds.add(dimensionId);
    findings.push({
      dimensionId,
      labelEn: spec.labelEn,
      labelZh: spec.labelZh,
      status,
      ...(matchedSnippet !== undefined ? { matchedSnippet } : {}),
      sourceIds: rightsSourceIds,
      explanationEn,
      explanationZh,
      ...(status !== 'detected_friendly'
        ? {
            questionToAskEn: spec.questionToAskEn,
            questionToAskZh: spec.questionToAskZh,
          }
        : {}),
    });
  };

  // Red flags first
  const allRightsMatch = matchSnippet(
    combinedText,
    /\b(?:all\s+rights|work\s+made\s+for\s+hire|assign(?:s|ment\s+of)?\s+(?:all\s+)?copyright)\b/i,
  );
  if (allRightsMatch !== undefined) {
    pushFinding(
      'all_rights_or_wfh',
      'detected_red_flag',
      allRightsMatch,
      'Detected "all rights", copyright assignment, or work-for-hire language. This may permanently transfer ownership away from the author.',
      '检测到“全部权利（All Rights）”“著作权转让”或“雇佣作品”表述，可能永久剥夺作者版权。',
    );
  }

  const perpetualExclMatch = matchSnippet(
    combinedText,
    /\b(?:perpetual|irrevocable|permanent)\s+(?:worldwide\s+)?exclusive\b/i,
  );
  if (perpetualExclMatch !== undefined) {
    pushFinding(
      'perpetual_exclusive',
      'detected_red_flag',
      perpetualExclMatch,
      'Detected perpetual or irrevocable exclusive rights language, which can block future reprints or collections.',
      '检测到永久性或不可撤销的独家权利表述，可能阻碍作品未来结集或转载。',
    );
  }

  const moralWaiverMatch = matchSnippet(
    combinedText,
    /\bwaiv(?:e|es|ing|er\s+of)\s+(?:all\s+)?moral\s+rights\b/i,
  );
  if (moralWaiverMatch !== undefined) {
    pushFinding(
      'moral_rights_waiver',
      'detected_red_flag',
      moralWaiverMatch,
      'Detected a moral rights waiver, which can weaken attribution or editorial integrity protections.',
      '检测到放弃著作人身权（Moral Rights）表述，可能削弱署名与作品完整权保障。',
    );
  }

  // Copyright retention / reversion
  const copyrightRetainMatch = matchSnippet(
    combinedText,
    /\b(?:copyright\s+(?:remains|reverts|stays)\s+with\s+(?:the\s+)?author|author\s+retains\s+(?:full\s+)?copyright|rights?\s+revert(?:s|ing)?\s+(?:immediately\s+)?(?:to\s+the\s+author|upon\s+publication))\b/i,
  );
  if (copyrightRetainMatch !== undefined) {
    pushFinding(
      'copyright_retention',
      'detected_friendly',
      copyrightRetainMatch,
      'Official text indicates copyright remains with or reverts to the author.',
      '官方原文表明著作权归作者保留或在刊发后回归作者。',
    );
  }

  const reversionMatch = matchSnippet(
    combinedText,
    /\b(?:rights?\s+revert(?:s|ing)?\s+(?:automatically\s+)?(?:to\s+the\s+author|upon\s+publication|after\s+\d+\s+\w+))\b/i,
  );
  if (reversionMatch !== undefined) {
    pushFinding(
      'reversion_on_publication',
      'detected_friendly',
      reversionMatch,
      'Explicit rights reversion language is present in the publisher terms.',
      '官方条款中明确写明了权利回归机制。',
    );
  }

  // First serial scope
  const firstSerialMatch = matchSnippet(
    combinedText,
    /\b(?:first\s+(?:north\s+american\s+)?(?:world\s+)?(?:english[- ]language\s+)?(?:print\s+and\s+)?(?:electronic\s+)?serial\s+rights?|FNASR|first\s+world\s+english\s+rights?)\b/i,
  );
  if (firstSerialMatch !== undefined) {
    pushFinding(
      'first_serial_scope',
      'detected_friendly',
      firstSerialMatch,
      `Scoped to standard first serial publication rights (${firstSerialMatch}).`,
      `授权范围限定为规范的首发权（${firstSerialMatch}）。`,
    );
  }

  // Exclusivity window
  const exclusivityPeriodLabel = extractExclusivityWindow(combinedText);
  if (exclusivityPeriodLabel !== null) {
    const isLong = /\b(?:year|years|12\s+months|18\s+months|24\s+months)\b/i.test(
      exclusivityPeriodLabel,
    );
    pushFinding(
      'exclusivity_window',
      isLong ? 'detected_caution' : 'detected_friendly',
      exclusivityPeriodLabel,
      isLong
        ? `Exclusivity window of ${exclusivityPeriodLabel} is longer than typical 3–6 month magazine terms; confirm start date.`
        : `Standard finite exclusivity window (${exclusivityPeriodLabel}).`,
      isLong
        ? `独占期为 ${exclusivityPeriodLabel}，长于常见 3–6 个月标准，建议确认起算日。`
        : `有限的规范独占期（${exclusivityPeriodLabel}）。`,
    );
  }

  // Electronic / archival
  const archivalMatch = matchSnippet(
    combinedText,
    /\b(?:non[- ]exclusive\s+(?:online\s+|electronic\s+)?archiv(?:e|al)|keep\s+(?:the\s+work\s+)?in\s+(?:our\s+)?(?:online\s+)?archive|electronic\s+rights?)\b/i,
  );
  if (archivalMatch !== undefined) {
    const isNonExclusive = /non[- ]exclusive/i.test(archivalMatch);
    pushFinding(
      'archival_electronic',
      isNonExclusive ? 'detected_friendly' : 'detected_caution',
      archivalMatch,
      isNonExclusive
        ? 'Non-exclusive online archival rights allow you to reprint elsewhere after exclusivity.'
        : 'Electronic/archival rights mentioned; confirm they are non-exclusive after the initial window.',
      isNonExclusive
        ? '非独家线上归档权，独占期满后不影响你在他处再版。'
        : '提及电子/归档权利，建议确认独占期后为非独家。',
    );
  }

  // Anthology / reprint
  const anthologyMatch = matchSnippet(
    combinedText,
    /\b(?:antholog(?:y|ies)|best[- ]of|reprint\s+rights?)\b/i,
  );
  if (anthologyMatch !== undefined) {
    pushFinding(
      'reprint_anthology',
      'detected_caution',
      anthologyMatch,
      'Anthology or reprint rights are referenced; verify whether this is non-exclusive and pays extra.',
      '提及选集或转载权，建议确认是否为非独家及是否另付稿费。',
    );
  }

  // Audio / podcast
  const audioMatch = matchSnippet(combinedText, /\b(?:audio|podcast)\s+rights?\b/i);
  if (audioMatch !== undefined) {
    pushFinding(
      'audio_podcast',
      'detected_caution',
      audioMatch,
      'Audio/podcast rights are referenced; check exclusivity and reversion timing.',
      '提及有声/播客权，建议确认独占范围与回归时间。',
    );
  }

  // Translation rights
  const translationMatch = matchSnippet(
    combinedText,
    /\b(?:translation\s+rights?|english[- ]language\s+only|non[- ]english)\b/i,
  );
  if (translationMatch !== undefined) {
    pushFinding(
      'translation_rights',
      /english[- ]language\s+only|non[- ]english/i.test(translationMatch)
        ? 'detected_friendly'
        : 'detected_caution',
      translationMatch,
      'Translation or language scope is mentioned; verify your Chinese/non-English rights remain unrestricted.',
      '提及翻译或语种范围，请核实中文及其他非英语发表权不受限制。',
    );
  }

  // AI training / policy
  const aiTrainingMatch = matchSnippet(
    combinedText,
    /\b(?:AI\s+training|text\s+and\s+data\s+mining|machine\s+learning\s+training)\b/i,
  );
  if (aiTrainingMatch !== undefined) {
    pushFinding(
      'ai_training_clause',
      'detected_caution',
      aiTrainingMatch,
      'AI training or text-and-data-mining language appears; confirm whether it protects against or authorizes AI training.',
      '出现 AI 训练或文本数据挖掘表述，请确认是禁止抓取还是授予训练许可。',
    );
  }

  const unstatedDimensions = RIGHTS_TAXONOMY.map((s) => s.id).filter(
    (id) =>
      !detectedIds.has(id) &&
      id !== 'all_rights_or_wfh' &&
      id !== 'perpetual_exclusive' &&
      id !== 'moral_rights_waiver',
  );

  const hasRedFlags = findings.some((f) => f.status === 'detected_red_flag');
  const hasCautions = findings.some((f) => f.status === 'detected_caution');
  const hasFriendly = findings.some((f) => f.status === 'detected_friendly');

  let copyrightRetained: 'yes' | 'no' | 'unknown' = 'unknown';
  if (allRightsMatch !== undefined) {
    copyrightRetained = 'no';
  } else if (copyrightRetainMatch !== undefined || firstSerialMatch !== undefined) {
    copyrightRetained = 'yes';
  }

  let overallRisk: RightsRiskLevel;
  if (hasRedFlags) {
    overallRisk = 'high_caution';
  } else if (
    opportunity.verificationStatus !== 'verified' ||
    (!hasFriendly && !hasCautions) ||
    rightsSourceIds.length === 0
  ) {
    overallRisk = 'unknown_unverified';
  } else if (hasCautions) {
    overallRisk = 'standard_caution';
  } else {
    overallRisk = 'author_friendly';
  }

  const writerSummaryEn =
    overallRisk === 'high_caution'
      ? `High caution: potential red-flag rights language detected for ${opportunity.publisher}. Review the full contract carefully before signing.`
      : overallRisk === 'unknown_unverified'
        ? `Unverified or incomplete rights disclosure for ${opportunity.publisher}. Do not assume standard First Serial Rights without reading the official contract.`
        : overallRisk === 'standard_caution'
          ? `Mostly standard literary terms for ${opportunity.publisher}, with ${findings.filter((f) => f.status === 'detected_caution').length} clause(s) to double-check before signing.`
          : `Author-friendly evidenced rights posture for ${opportunity.publisher} (standard limited serial grant).`;

  const writerSummaryZh =
    overallRisk === 'high_caution'
      ? `高度警惕：在 ${opportunity.publisher} 的条款中检测到高危版权红旗表述，签约前务必逐条核对完整合同。`
      : overallRisk === 'unknown_unverified'
        ? `${opportunity.publisher} 的版权条款未充分披露或尚未核验，切勿默认按规范首发权处理，请在投稿/签约前核对官方说明。`
        : overallRisk === 'standard_caution'
          ? `${opportunity.publisher} 整体符合文学刊物常见规范，但有 ${findings.filter((f) => f.status === 'detected_caution').length} 项条款建议在签约前重点确认。`
          : `${opportunity.publisher} 的已核验版权条款对作者友好（符合规范的有限首发授权）。`;

  return {
    opportunityId: opportunity.id,
    publisher: opportunity.publisher,
    title: opportunity.title,
    overallRisk,
    copyrightRetained,
    exclusivityPeriodLabel,
    hasRedFlags,
    findings,
    unstatedDimensions,
    writerSummaryEn,
    writerSummaryZh,
    evidenceSourceIds: rightsSourceIds,
  };
}

/** Build a side-by-side Rights Comparison Matrix across multiple opportunities. */
export function buildRightsComparisonMatrix(
  opportunities: readonly Opportunity[],
): readonly RightsComparisonRow[] {
  return opportunities.map((opp) => {
    const report = analyzeOpportunityRights(opp);
    return {
      opportunityId: opp.id,
      publisher: opp.publisher,
      title: opp.title,
      overallRisk: report.overallRisk,
      copyrightRetained: report.copyrightRetained,
      exclusivityPeriodLabel: report.exclusivityPeriodLabel,
      redFlagCount: report.findings.filter((f) => f.status === 'detected_red_flag').length,
      cautionCount: report.findings.filter((f) => f.status === 'detected_caution').length,
      friendlyCount: report.findings.filter((f) => f.status === 'detected_friendly').length,
      unstatedCount: report.unstatedDimensions.length,
    };
  });
}
