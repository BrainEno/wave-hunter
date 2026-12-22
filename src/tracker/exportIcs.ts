/**
 * RFC 5545 iCalendar (.ics) exporter for WaveHunter submission milestones:
 * - Planned submission deadlines (from catalog official deadlines)
 * - Expected editorial follow-up query dates (submittedAt + expectedResponseDays)
 * - Rights exclusivity reversion dates (rightsExclusivityUntil)
 *
 * Strictly metadata-only: zero manuscript text is ever included.
 */

import type { Opportunity } from '../domain/opportunity';
import { assertNoManuscriptInExport } from '../export/dossierExporter';
import { ACTIVE_SUBMISSION_STATUSES, type TrackerState } from './types';

const MS_PER_DAY = 86_400_000;

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function formatIcsUtcStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return '20261223T000000Z';
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
    d.getUTCHours(),
  )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
}

function formatIcsDateOnly(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}

function addDaysToIso(iso: string, days: number): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return new Date(ms + days * MS_PER_DAY).toISOString();
}

function foldIcsLine(line: string): string {
  if (line.length <= 75) return line;
  const chunks: string[] = [];
  let cursor = 0;
  while (cursor < line.length) {
    const limit = cursor === 0 ? 75 : 74;
    const part = line.slice(cursor, cursor + limit);
    chunks.push(cursor === 0 ? part : ` ${part}`);
    cursor += limit;
  }
  return chunks.join('\r\n');
}

export interface IcsExportResult {
  readonly filename: string;
  readonly mimeType: 'text/calendar;charset=utf-8';
  readonly eventCount: number;
  readonly content: string;
  readonly manuscriptTextIncluded: false;
}

/** Generate an RFC 5545 .ics calendar file from local submission tracker milestones. */
export function exportTrackerToIcs(
  state: TrackerState,
  opportunitiesById: ReadonlyMap<string, Opportunity>,
  generatedAtIso: string,
): IcsExportResult {
  assertNoManuscriptInExport(state, 'trackerIcsExport');
  const workMap = new Map(state.works.map((w) => [w.id, w]));
  const dtStamp = formatIcsUtcStamp(generatedAtIso);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//WaveHunter//Local Submission Tracker//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  let eventCount = 0;

  for (const sub of state.submissions) {
    const workTitle = workMap.get(sub.workId)?.title ?? sub.workId;
    const opp = opportunitiesById.get(sub.opportunityId);

    // 1. Planned submission deadline
    if (sub.status === 'planned' && opp !== undefined && opp.deadline.kind === 'known') {
      const dateStr = formatIcsDateOnly(opp.deadline.at);
      if (dateStr !== null) {
        eventCount += 1;
        lines.push('BEGIN:VEVENT');
        lines.push(foldIcsLine(`UID:wh-deadline-${sub.id}@wavehunter.local`));
        lines.push(`DTSTAMP:${dtStamp}`);
        lines.push(`DTSTART;VALUE=DATE:${dateStr}`);
        lines.push(
          foldIcsLine(`SUMMARY:${escapeIcsText(`[Deadline] ${sub.publisherName} — ${workTitle}`)}`),
        );
        lines.push(
          foldIcsLine(
            `DESCRIPTION:${escapeIcsText(
              `Planned submission deadline for "${workTitle}" to ${sub.opportunityTitle}.${sub.officialUrl !== undefined ? ` Official URL: ${sub.officialUrl}` : ''}`,
            )}`,
          ),
        );
        lines.push('END:VEVENT');
      }
    }

    // 2. Follow-up query date for active submissions
    if (
      ACTIVE_SUBMISSION_STATUSES.has(sub.status) &&
      sub.submittedAt !== undefined &&
      sub.expectedResponseDays !== undefined
    ) {
      const queryIso = addDaysToIso(sub.submittedAt, sub.expectedResponseDays);
      const dateStr = queryIso !== null ? formatIcsDateOnly(queryIso) : null;
      if (dateStr !== null) {
        eventCount += 1;
        lines.push('BEGIN:VEVENT');
        lines.push(foldIcsLine(`UID:wh-query-${sub.id}@wavehunter.local`));
        lines.push(`DTSTAMP:${dtStamp}`);
        lines.push(`DTSTART;VALUE=DATE:${dateStr}`);
        lines.push(
          foldIcsLine(
            `SUMMARY:${escapeIcsText(`[Status Query Eligible] ${sub.publisherName} — ${workTitle}`)}`,
          ),
        );
        lines.push(
          foldIcsLine(
            `DESCRIPTION:${escapeIcsText(
              `Submitted on ${sub.submittedAt}. Expected response window (${sub.expectedResponseDays} days) reached; check publisher query guidelines.`,
            )}`,
          ),
        );
        lines.push('END:VEVENT');
      }
    }

    // 3. Rights exclusivity reversion date for accepted works
    if (sub.status === 'accepted' && sub.rightsExclusivityUntil !== undefined) {
      const dateStr = formatIcsDateOnly(sub.rightsExclusivityUntil);
      if (dateStr !== null) {
        eventCount += 1;
        lines.push('BEGIN:VEVENT');
        lines.push(foldIcsLine(`UID:wh-rights-${sub.id}@wavehunter.local`));
        lines.push(`DTSTAMP:${dtStamp}`);
        lines.push(`DTSTART;VALUE=DATE:${dateStr}`);
        lines.push(
          foldIcsLine(
            `SUMMARY:${escapeIcsText(`[Rights Reversion] ${sub.publisherName} — ${workTitle}`)}`,
          ),
        );
        lines.push(
          foldIcsLine(
            `DESCRIPTION:${escapeIcsText(
              `Recorded exclusivity window for "${workTitle}" with ${sub.publisherName} ends on ${sub.rightsExclusivityUntil}. Verify contract before submitting reprints or translations.`,
            )}`,
          ),
        );
        lines.push('END:VEVENT');
      }
    }
  }

  lines.push('END:VCALENDAR');
  const dateTag = generatedAtIso.slice(0, 10);

  return {
    filename: `wavehunter-submissions-${dateTag}.ics`,
    mimeType: 'text/calendar;charset=utf-8',
    eventCount,
    content: `${lines.join('\r\n')}\r\n`,
    manuscriptTextIncluded: false,
  };
}
