/**
 * Deterministic Offline English Literary Correspondence Builder
 * with Side-by-Side Chinese Etiquette Annotations.
 *
 * Strictly metadata-only (zero manuscript text). Helps non-English writers
 * produce concise, idiomatic English cover letters, simultaneous-submission
 * withdrawal notices, overdue status queries, and rights-clarification emails.
 */

import { assertNoManuscriptInExport } from '../export/dossierExporter';
import type {
  CorrespondenceAnnotation,
  CorrespondenceInput,
  GeneratedCorrespondence,
} from './types';

function roundWordCount(words: number): string {
  const rounded = Math.max(100, Math.round(words / 100) * 100);
  return rounded.toLocaleString('en-US');
}

function genrePhrase(genre: CorrespondenceInput['genre']): string {
  switch (genre) {
    case 'fiction':
      return 'short story';
    case 'literary':
      return 'literary fiction piece';
    case 'speculative':
      return 'speculative fiction story';
    case 'flash':
      return 'flash fiction piece';
    case 'poetry':
      return 'poem';
    case 'nonfiction':
      return 'nonfiction essay';
    case 'translation':
      return 'literary translation';
  }
}

/** Generate a ready-to-send English literary email/letter with Chinese etiquette notes. */
export function generateLiteraryCorrespondence(
  input: CorrespondenceInput,
): GeneratedCorrespondence {
  assertNoManuscriptInExport(input, 'correspondenceInput');

  const salutation =
    input.editorSalutation !== undefined && input.editorSalutation.trim().length > 0
      ? input.editorSalutation.trim()
      : `Dear ${input.publisherName} Editors,`;
  const authorName = input.authorName.trim() || '[Your Name]';
  const workTitle = input.workTitle.trim() || '[Work Title]';
  const roundedWords = roundWordCount(input.wordCount);
  const genreLabel = genrePhrase(input.genre);

  if (input.kind === 'cover_letter') {
    const bioParagraph =
      input.authorBioEn !== undefined && input.authorBioEn.trim().length > 0
        ? input.authorBioEn.trim()
        : `${authorName} is an independent writer working in ${input.genre}.`;
    const simSentence =
      input.isSimultaneous === true
        ? ' This is a simultaneous submission, and I will notify you immediately if it is accepted elsewhere.'
        : '';

    const subjectEn = `Submission: "${workTitle}" (${roundedWords} words) — ${authorName}`;
    const bodyEn = [
      salutation,
      '',
      `Please consider my ${genreLabel}, "${workTitle}" (approximately ${roundedWords} words), for publication in ${input.publisherName}.${simSentence}`,
      '',
      bioParagraph,
      '',
      'Thank you very much for your time and consideration.',
      '',
      'Sincerely,',
      authorName,
    ].join('\n');

    const annotations: CorrespondenceAnnotation[] = [
      {
        sectionEn: 'Opening pitch (1–2 sentences)',
        sectionZh: '开场说明（1–2 句）',
        etiquetteTipEn:
          'English literary editors expect a crisp opening stating title, genre, and approximate word count—never summarize the plot or praise your own writing.',
        etiquetteTipZh:
          '英语文学期刊编辑偏爱极其简洁的开场：写明标题、体裁、约略词数即可，切忌剧透情节或自我评价“本文深刻动人”。',
      },
      {
        sectionEn: 'Simultaneous submission disclosure',
        sectionZh: '一稿多投诚实披露',
        etiquetteTipEn:
          'When submitting simultaneously, state it upfront and commit to immediate withdrawal upon acceptance elsewhere.',
        etiquetteTipZh:
          '若为一稿多投，主动注明并承诺“若他处录用将立即通知撤稿”是英语出版界的基本职业礼仪。',
      },
      {
        sectionEn: 'Third-person author bio',
        sectionZh: '第三人称作者简介',
        etiquetteTipEn:
          'Keep your bio to 2–3 sentences in third person so it can be reused if accepted.',
        etiquetteTipZh: '英文投稿简介惯例使用第三人称（2–3 句），方便录用后直接放进刊物作者栏。',
      },
    ];

    return {
      kind: 'cover_letter',
      subjectEn,
      bodyEn,
      annotations,
      manuscriptTextIncluded: false,
    };
  }

  if (input.kind === 'withdrawal_notice') {
    const dateNote =
      input.submittedDateIso !== undefined && input.submittedDateIso.trim().length > 0
        ? ` submitted on ${input.submittedDateIso.trim()}`
        : '';
    const subjectEn = `Withdrawal: "${workTitle}" — ${authorName}`;
    const bodyEn = [
      salutation,
      '',
      `I am writing to respectfully withdraw my ${genreLabel}, "${workTitle}"${dateNote}, from consideration at ${input.publisherName}, as it has been accepted for publication elsewhere.`,
      '',
      'Thank you sincerely for your time and for reading my work. I hope to submit another piece to you in the future.',
      '',
      'Best regards,',
      authorName,
    ].join('\n');

    const annotations: CorrespondenceAnnotation[] = [
      {
        sectionEn: 'Immediate polite withdrawal',
        sectionZh: '及时礼貌撤稿',
        etiquetteTipEn:
          'Send a withdrawal notice as soon as another journal accepts your piece; do not name the accepting journal unless asked.',
        etiquetteTipZh:
          '作品一经他刊录用应立即发信撤回其余在审投稿；无需透露录用刊物名称，保持简短致谢即可。',
      },
    ];

    return {
      kind: 'withdrawal_notice',
      subjectEn,
      bodyEn,
      annotations,
      manuscriptTextIncluded: false,
    };
  }

  if (input.kind === 'status_query') {
    const datePhrase =
      input.submittedDateIso !== undefined && input.submittedDateIso.trim().length > 0
        ? ` on ${input.submittedDateIso.trim()}`
        : '';
    const subjectEn = `Status Query: "${workTitle}" — ${authorName}`;
    const bodyEn = [
      salutation,
      '',
      `I hope this message finds you well. I am writing to politely inquire about the status of my ${genreLabel}, "${workTitle}", which I submitted to ${input.publisherName}${datePhrase}.`,
      '',
      'I completely understand how busy editorial queues can be and appreciate your time and consideration.',
      '',
      'Warm regards,',
      authorName,
    ].join('\n');

    const annotations: CorrespondenceAnnotation[] = [
      {
        sectionEn: 'Non-pressuring status check',
        sectionZh: '温和不催促的进度询问',
        etiquetteTipEn:
          'Only query after the publisher’s stated response window has passed; keep the tone brief and appreciative.',
        etiquetteTipZh: '仅在超过官方标注的常规审稿周期后再发询问信，措辞务必客气简短。',
      },
    ];

    return {
      kind: 'status_query',
      subjectEn,
      bodyEn,
      annotations,
      manuscriptTextIncluded: false,
    };
  }

  // rights_clarification
  const questions =
    input.rightsQuestionsEn !== undefined && input.rightsQuestionsEn.length > 0
      ? input.rightsQuestionsEn
      : [
          'Could you please confirm that I retain full copyright to the work?',
          'Does this agreement apply strictly to English-language publication, leaving all non-English translation rights with the author?',
          'When does the exclusivity window end, and are archival rights non-exclusive afterward?',
        ];

  const subjectEn = `Rights Clarification: "${workTitle}" — ${authorName}`;
  const bodyEn = [
    salutation,
    '',
    `Thank you again for your interest in "${workTitle}". Before I sign the publication agreement with ${input.publisherName}, could you kindly clarify the following points?`,
    '',
    ...questions.map((q, idx) => `${idx + 1}. ${q}`),
    '',
    'Thank you for your help—I look forward to working with your team.',
    '',
    'Best regards,',
    authorName,
  ].join('\n');

  const annotations: CorrespondenceAnnotation[] = [
    {
      sectionEn: 'Professional pre-signing rights inquiry',
      sectionZh: '签约前的专业版权确认',
      etiquetteTipEn:
        'Reputable literary editors expect authors to read agreements carefully and ask clear, numbered questions before signing.',
      etiquetteTipZh:
        '正规英语文学刊物编辑完全尊重作者在签约前逐条确认版权；用编号列出 1–3 个具体问题最高效且礼貌。',
    },
  ];

  return {
    kind: 'rights_clarification',
    subjectEn,
    bodyEn,
    annotations,
    manuscriptTextIncluded: false,
  };
}
