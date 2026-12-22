/**
 * Strictly client-side, in-memory Blind-Reading Identity Leak & Standard
 * Manuscript Format (Shunn) hygiene checker.
 *
 * PRIVACY INVARIANT: Manuscript excerpts passed to this module are inspected
 * strictly in memory and NEVER stored, logged, or transmitted.
 */

export interface FormatCheckIssue {
  readonly id: string;
  readonly severity: 'block' | 'warn' | 'info';
  readonly category: 'blind_reading' | 'shunn_format' | 'typography';
  readonly titleEn: string;
  readonly titleZh: string;
  readonly detailEn: string;
  readonly detailZh: string;
  readonly matchedSnippet?: string;
}

export interface ManuscriptFormatReport {
  readonly scannedCharCount: number;
  readonly estimatedWordCount: number;
  readonly shunnRoundedWordCount: number;
  readonly blindReadingSafe: boolean;
  readonly blockingCount: number;
  readonly warningCount: number;
  readonly issues: readonly FormatCheckIssue[];
}

export interface BlindReadingInput {
  readonly authorName?: string;
  readonly penName?: string;
  readonly authorEmail?: string;
  readonly blindReadingRequired: boolean;
  readonly manuscriptExcerpt: string;
}

export interface ShunnGuidelineItem {
  readonly id: string;
  readonly ruleEn: string;
  readonly ruleZh: string;
  readonly rationaleEn: string;
  readonly rationaleZh: string;
}

/** Curated bilingual Standard Manuscript Format (William Shunn) checklist. */
export const SHUNN_MANUSCRIPT_CHECKLIST: readonly ShunnGuidelineItem[] = [
  {
    id: 'font-spacing',
    ruleEn: '12-point Times New Roman (or classic serif), double-spaced, 1-inch margins',
    ruleZh: '12 号 Times New Roman（或经典衬线体）、双倍行距、四周 1 英寸页边距',
    rationaleEn: 'Universal default across English-language literary journals and contests.',
    rationaleZh: '英美文学期刊与文学奖最通用的审稿排版标准，方便编辑估算版面。',
  },
  {
    id: 'first-page-header',
    ruleEn: 'Top-left contact block (unless blind reading); top-right rounded word count',
    ruleZh: '首页左上角写联系信息（匿名审稿刊物除外）；右上角写百位取整后的约略词数',
    rationaleEn:
      'Shunn convention rounds word counts to the nearest 100 (e.g., "about 3,200 words").',
    rationaleZh: 'Shunn 规范习惯将词数四舍五入至百位（如 "about 3,200 words"）。',
  },
  {
    id: 'paragraph-indent',
    ruleEn:
      'Indent first line 0.5 inch using paragraph styles; no extra blank line between paragraphs',
    ruleZh: '段落首行缩进 0.5 英寸（用段落样式而非空格键），段与段之间不额外空行',
    rationaleEn: 'Blank lines are reserved strictly for scene breaks marked with a centered "#".',
    rationaleZh: '空行仅用于场景切换，且须在空行居中标注 "#" 或 "* * *" 防止翻页丢失。',
  },
  {
    id: 'blind-reading-scrub',
    ruleEn: 'For blind reading, strip author name from headers, filename, and DOCX/PDF properties',
    ruleZh: '投匿名审稿刊物时，务必清除页眉姓名、文件名中的作者名及 Word/PDF 文档属性',
    rationaleEn: 'Many contests automatically disqualify files containing identifying metadata.',
    rationaleZh: '许多英文文学奖会自动取消包含作者身份信息的匿名稿件资格。',
  },
  {
    id: 'ending-marker',
    ruleEn: 'Center "#" or "END" after the final line of a short story',
    ruleZh: '短篇小说末尾居中标注 "#" 或 "END"',
    rationaleEn: 'Confirms to editors that the final page was not truncated during conversion.',
    rationaleZh: '向编辑明确示意稿件已完整结束，未在格式转换中发生截断。',
  },
];

/** Round word count to the nearest 100 per William Shunn manuscript format convention. */
export function roundToShunnWordCount(exactWords: number): number {
  if (exactWords <= 0) return 0;
  if (exactWords < 100) return Math.round(exactWords / 10) * 10;
  return Math.round(exactWords / 100) * 100;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countWordsSimple(text: string): number {
  const trimmed = text.trim();
  if (trimmed.length === 0) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Inspect an in-memory manuscript excerpt for blind-reading identity leaks and
 * common Standard Manuscript Format hygiene issues.
 */
export function runManuscriptFormatCheck(input: BlindReadingInput): ManuscriptFormatReport {
  const text = input.manuscriptExcerpt;
  const issues: FormatCheckIssue[] = [];
  const exactWords = countWordsSimple(text);
  const shunnRoundedWordCount = roundToShunnWordCount(exactWords);

  // 1. Blind-reading identity leak checks
  if (input.blindReadingRequired) {
    const tokensToCheck: Array<{ labelEn: string; labelZh: string; value: string }> = [];
    if (input.authorName && input.authorName.trim().length >= 2) {
      tokensToCheck.push({
        labelEn: 'Author name',
        labelZh: '作者姓名',
        value: input.authorName.trim(),
      });
    }
    if (input.penName && input.penName.trim().length >= 2) {
      tokensToCheck.push({
        labelEn: 'Pen name',
        labelZh: '笔名',
        value: input.penName.trim(),
      });
    }
    if (input.authorEmail && input.authorEmail.trim().length >= 4) {
      tokensToCheck.push({
        labelEn: 'Email address',
        labelZh: '电子邮箱',
        value: input.authorEmail.trim(),
      });
    }

    for (const token of tokensToCheck) {
      const re = new RegExp(escapeRegExp(token.value), 'i');
      const m = re.exec(text);
      if (m) {
        issues.push({
          id: `blind-leak-${token.labelEn.toLowerCase().replace(/\s+/g, '-')}`,
          severity: 'block',
          category: 'blind_reading',
          titleEn: `Blind-reading leak: ${token.labelEn} found in manuscript text`,
          titleZh: `匿名审稿泄密风险：正文/页眉中检测到${token.labelZh}`,
          detailEn: `Remove all occurrences of "${token.value}" from the manuscript body, headers, and file metadata before uploading.`,
          detailZh: `上传前请从稿件正文、页眉与文档属性中彻底删除“${token.value}”。`,
          matchedSnippet: m[0],
        });
      }
    }

    const emailMatch = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.exec(text);
    if (emailMatch && !issues.some((i) => i.id === 'blind-leak-email-address')) {
      issues.push({
        id: 'blind-leak-generic-email',
        severity: 'block',
        category: 'blind_reading',
        titleEn: 'Blind-reading leak: email address detected in text',
        titleZh: '匿名审稿泄密风险：检测到电子邮箱地址',
        detailEn: 'Strip contact email addresses from blind-reading submissions.',
        detailZh: '匿名审稿稿件内不得保留任何个人联系邮箱。',
        matchedSnippet: emailMatch[0],
      });
    }

    const bylineMatch = /^\s*[Bb]y\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+/m.exec(text);
    if (bylineMatch) {
      issues.push({
        id: 'blind-leak-byline',
        severity: 'warn',
        category: 'blind_reading',
        titleEn: 'Possible author byline detected ("By ...")',
        titleZh: '检测到疑似作者署名行（"By ..."）',
        detailEn: 'Verify that no author byline remains below the title on page 1.',
        detailZh: '请核查首页标题下方是否仍残留作者署名行。',
        matchedSnippet: bylineMatch[0].trim(),
      });
    }
  }

  // 2. Shunn typography & spacing checks
  if (/ {2,}[A-Za-z]/.test(text) && /\.\s{2,}[A-Z]/.test(text)) {
    issues.push({
      id: 'shunn-double-spaces',
      severity: 'warn',
      category: 'typography',
      titleEn: 'Double spaces after sentences detected',
      titleZh: '检测到句号后的双空格',
      detailEn: 'Modern literary submissions use a single space after sentence-ending punctuation.',
      detailZh: '现代英文文学投稿规范统一在句号后仅保留单个空格。',
    });
  }

  const hasStraightQuotes = /"[^"\n]+"/.test(text);
  const hasCurlyQuotes = /[“”‘’]/.test(text);
  if (hasStraightQuotes && hasCurlyQuotes) {
    issues.push({
      id: 'shunn-mixed-quotes',
      severity: 'warn',
      category: 'typography',
      titleEn: 'Mixed straight and curly quotation marks',
      titleZh: '混用了英文直引号与弯引号',
      detailEn: 'Standardize quotation marks across the entire manuscript for clean copyediting.',
      detailZh: '建议全文统一使用弯引号（或统一使用直引号），避免混用。',
    });
  }

  if (/\t/.test(text)) {
    issues.push({
      id: 'shunn-raw-tabs',
      severity: 'info',
      category: 'shunn_format',
      titleEn: 'Raw tab characters found',
      titleZh: '检测到手动制表符 (Tab)',
      detailEn:
        'In Word/Google Docs, prefer first-line paragraph indents (0.5 in) over manual Tab characters.',
      detailZh: '在 Word 或 Google Docs 中建议使用段落首行缩进（0.5 英寸）而非手动敲 Tab。',
    });
  }

  if (/\n{3,}/.test(text) && !/^\s*(?:#|\*\s*\*\s*\*)\s*$/m.test(text)) {
    issues.push({
      id: 'shunn-unmarked-scene-break',
      severity: 'warn',
      category: 'shunn_format',
      titleEn: 'Multiple blank lines without a "#" scene-break marker',
      titleZh: '存在连续空行但未标注 "#" 场景分隔符',
      detailEn:
        'Mark intentional scene breaks with a centered "#" so editors do not miss them across page breaks.',
      detailZh: '请用居中的 "#" 标明场景切换，防止排版跨页时编辑漏看空行。',
    });
  }

  const blockingCount = issues.filter((i) => i.severity === 'block').length;
  const warningCount = issues.filter((i) => i.severity === 'warn').length;

  return {
    scannedCharCount: text.length,
    estimatedWordCount: exactWords,
    shunnRoundedWordCount,
    blindReadingSafe: blockingCount === 0,
    blockingCount,
    warningCount,
    issues,
  };
}
