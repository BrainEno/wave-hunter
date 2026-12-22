/**
 * Deterministic AST-based Catalog Update Proposal -> Unified Git Diff engine.
 *
 * Reads a `wavehunter-catalog-update-proposal/v1` JSON payload, validates it
 * strictly against the live `src/data/realCatalog.ts` baseline (rejecting
 * synthetic_demo proposals, stale previousEvidence snapshots, unconfirmed
 * changes, forged appliedToStaticCatalog flags, and manuscript content),
 * performs surgical TypeScript AST edits ONLY on the targeted opportunity
 * fields and their evidence entries, and produces a deterministic POSIX/Git
 * unified diff for human review — NEVER mutating `src/data/realCatalog.ts`.
 */

import path from 'node:path';
import ts from 'typescript';
import type { BatchCheckableEntry } from '../batch/batchEvaluator';
import {
  buildRealCheckableEntries,
  loadRealCatalog,
  normalizeRealRightsValue,
} from '../data/realCatalog';
import { validateCatalog, validateOpportunityFieldValue } from '../domain/validation';
import { assertNoManuscriptInExport } from '../export/dossierExporter';
import type { AuditError } from './catalogAuditor';
import {
  inspectOpportunityFieldStates,
  REVERIFIABLE_CLAIM_FIELDS,
  validateCatalogUpdateProposal,
  type CatalogUpdateProposal,
  type FieldUpdateProposalItem,
  type ReverifiableClaimField,
} from './reverification';

export const DEFAULT_REAL_CATALOG_REL_PATH = 'src/data/realCatalog.ts';

export interface ProposalDiffSummary {
  readonly proposalId: string;
  readonly catalogKind: CatalogUpdateProposal['catalogKind'];
  readonly opportunityCount: number;
  readonly opportunityIds: readonly string[];
  readonly claimFields: readonly ReverifiableClaimField[];
  readonly actionCounts: {
    readonly add: number;
    readonly replace: number;
    readonly revoke: number;
  };
  readonly validationStatus: 'PASSED';
}

export interface ProposalDiffSuccess {
  readonly ok: true;
  readonly summary: ProposalDiffSummary;
  readonly proposal: CatalogUpdateProposal;
  readonly updatedSource: string;
  readonly unifiedDiff: string;
}

export interface ProposalDiffFailure {
  readonly ok: false;
  readonly errors: readonly AuditError[];
}

export type ProposalDiffResult = ProposalDiffSuccess | ProposalDiffFailure;

/**
 * Normalize any Windows or POSIX path separator to canonical forward slashes
 * for Git diff headers and cross-platform assertions.
 */
export function toPosixPath(inputPath: string): string {
  return inputPath.replace(/\\/g, '/');
}

/**
 * Validate a CLI input or output file path against null bytes, path traversal,
 * and forbidden write targets (such as `src/data/realCatalog.ts` or `public/runtime/`).
 */
export function validateSafeCliPath(
  rawPath: string,
  options: {
    readonly repoRoot: string;
    readonly mode: 'input' | 'output';
  },
):
  | { readonly ok: true; readonly resolvedPath: string }
  | { readonly ok: false; readonly error: string } {
  if (typeof rawPath !== 'string' || rawPath.trim() === '') {
    return { ok: false, error: `Expected a non-empty ${options.mode} file path.` };
  }
  if (rawPath.includes('\0')) {
    return { ok: false, error: 'Path contains forbidden null byte.' };
  }

  const posix = toPosixPath(rawPath.trim());
  const segments = posix.split('/');
  if (segments.includes('..')) {
    return {
      ok: false,
      error: `Path traversal ("..") is not permitted in ${options.mode} path: ${rawPath}`,
    };
  }

  const resolved = path.resolve(options.repoRoot, rawPath.trim());
  const relFromRepo = toPosixPath(path.relative(options.repoRoot, resolved));

  if (options.mode === 'output') {
    if (
      relFromRepo === DEFAULT_REAL_CATALOG_REL_PATH ||
      relFromRepo.startsWith('src/') ||
      relFromRepo.startsWith('public/runtime/') ||
      relFromRepo === 'public/runtime'
    ) {
      return {
        ok: false,
        error: `Refusing to write patch output inside protected source/runtime path: ${relFromRepo}`,
      };
    }
  }

  return { ok: true, resolvedPath: resolved };
}

function escapeTsString(value: string): string {
  return `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n')}'`;
}

function formatTsLiteral(value: unknown, indent: string): string {
  if (value === null) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') return escapeTsString(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    const items = value.map((item) => formatTsLiteral(item, `${indent}  `));
    const inline = `[${items.join(', ')}]`;
    if (inline.length <= 72 && !inline.includes('\n')) return inline;
    return `[\n${items.map((item) => `${indent}  ${item},`).join('\n')}\n${indent}]`;
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => a.localeCompare(b));
    if (entries.length === 0) return '{}';
    const pairs = entries.map(([k, v]) => {
      const key = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : escapeTsString(k);
      return `${key}: ${formatTsLiteral(v, `${indent}  `)}`;
    });
    const inline = `{ ${pairs.join(', ')} }`;
    if (inline.length <= 76 && !inline.includes('\n')) return inline;
    return `{\n${pairs.map((pair) => `${indent}  ${pair},`).join('\n')}\n${indent}}`;
  }
  return 'undefined';
}

function getPropertyName(prop: ts.ObjectLiteralElementLike): string | null {
  if (!ts.isPropertyAssignment(prop)) return null;
  if (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) {
    return prop.name.text;
  }
  return null;
}

function findProperty(
  obj: ts.ObjectLiteralExpression,
  name: string,
): ts.PropertyAssignment | undefined {
  for (const prop of obj.properties) {
    if (ts.isPropertyAssignment(prop) && getPropertyName(prop) === name) {
      return prop;
    }
  }
  return undefined;
}

function getLineIndent(sourceText: string, pos: number): string {
  const lineStart = sourceText.lastIndexOf('\n', pos - 1) + 1;
  const prefix = sourceText.slice(lineStart, pos);
  const match = /^[ \t]*/.exec(prefix);
  return match?.[0] ?? '';
}

function findOpportunitiesArray(sourceFile: ts.SourceFile): ts.ArrayLiteralExpression | undefined {
  for (const stmt of sourceFile.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (
        ts.isIdentifier(decl.name) &&
        decl.name.text === 'REAL_CATALOG_RAW' &&
        decl.initializer !== undefined &&
        ts.isObjectLiteralExpression(decl.initializer)
      ) {
        const oppProp = findProperty(decl.initializer, 'opportunities');
        if (oppProp !== undefined && ts.isArrayLiteralExpression(oppProp.initializer)) {
          return oppProp.initializer;
        }
      }
    }
  }
  return undefined;
}

function findOpportunityObject(
  oppArray: ts.ArrayLiteralExpression,
  opportunityId: string,
): { readonly node: ts.ObjectLiteralExpression; readonly index: number } | undefined {
  for (let i = 0; i < oppArray.elements.length; i += 1) {
    const elem = oppArray.elements[i];
    if (elem === undefined || !ts.isObjectLiteralExpression(elem)) continue;
    const idProp = findProperty(elem, 'id');
    if (
      idProp !== undefined &&
      ts.isStringLiteral(idProp.initializer) &&
      idProp.initializer.text === opportunityId
    ) {
      return { node: elem, index: i };
    }
  }
  return undefined;
}

function mapClaimFieldToCatalogProperty(claimField: ReverifiableClaimField): string {
  return claimField === 'rights' ? 'rightsSummary' : claimField;
}

function deterministicSourceId(opportunityId: string, claimField: ReverifiableClaimField): string {
  const slug = opportunityId.replace(/^real-/, '');
  return `ev-${slug}-${claimField}-reverified`;
}

function formatSourceEvidenceBlock(
  change: FieldUpdateProposalItem,
  rawField: string,
  itemIndent: string,
): string {
  const prop = change.proposedEvidence;
  if (
    prop === null ||
    prop.sourceUrl === null ||
    prop.excerpt === null ||
    prop.sourceType === null
  ) {
    throw new Error('Cannot format SourceEvidence block without proposedEvidence.');
  }
  const verificationMethod =
    change.previousStatus === 'disputed' &&
    change.proposedStatus === 'verified' &&
    change.conflictResolutionNote !== undefined
      ? `Manual conflict resolution via Catalog Update Proposal: ${change.conflictResolutionNote}`
      : 'Manual field-level reverification via Catalog Update Proposal';
  const inner = `${itemIndent}  `;
  const lines = [
    `${itemIndent}{`,
    `${inner}sourceId: ${escapeTsString(deterministicSourceId(change.opportunityId, change.claimField))},`,
    `${inner}sourceUrl: ${escapeTsString(prop.sourceUrl)},`,
    `${inner}sourceType: ${escapeTsString(prop.sourceType)},`,
    `${inner}retrievedAt: ${escapeTsString(prop.retrievedAt ?? change.verifiedAt)},`,
    `${inner}publishedOrUpdatedAt: ${escapeTsString(change.verifiedAt)},`,
    `${inner}claimFields: [${escapeTsString(rawField)}],`,
    `${inner}verificationMethod: ${escapeTsString(verificationMethod)},`,
    `${inner}excerpt: ${escapeTsString(prop.excerpt)},`,
    `${itemIndent}}`,
  ];
  return lines.join('\n');
}

interface TextSpanEdit {
  readonly start: number;
  readonly end: number;
  readonly replacement: string;
}

function applySpanEdits(
  sourceText: string,
  edits: readonly TextSpanEdit[],
): { readonly ok: true; readonly text: string } | { readonly ok: false; readonly error: string } {
  const ascending = [...edits].sort((a, b) => a.start - b.start || a.end - b.end);
  for (let i = 0; i < ascending.length; i += 1) {
    const curr = ascending[i]!;
    if (curr.start < 0 || curr.end < curr.start || curr.end > sourceText.length) {
      return { ok: false, error: `Invalid AST text span [${curr.start}, ${curr.end}].` };
    }
    const next = ascending[i + 1];
    if (next !== undefined && curr.end > next.start) {
      return {
        ok: false,
        error: `Overlapping AST text edits detected at [${curr.start}, ${curr.end}] and [${next.start}, ${next.end}].`,
      };
    }
  }
  const descending = [...ascending].reverse();
  let out = sourceText;
  for (const edit of descending) {
    out = out.slice(0, edit.start) + edit.replacement + out.slice(edit.end);
  }
  return { ok: true, text: out };
}

function extractCatalogValueForChange(
  change: FieldUpdateProposalItem,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly error: string } {
  if (change.proposedEvidence === null) {
    return { ok: true, value: undefined };
  }

  const fieldCheck = validateOpportunityFieldValue(
    change.claimField,
    change.proposedEvidence.value,
    {
      requireStructuredRights: true,
    },
  );
  if (!fieldCheck.ok) {
    return {
      ok: false,
      error: fieldCheck.errors.map((err) => `${err.path}: ${err.message}`).join('; '),
    };
  }

  if (change.claimField === 'rights') {
    const structured = fieldCheck.value as {
      readonly summary: string;
      readonly unavailableRights: readonly string[];
    };
    return { ok: true, value: structured.summary };
  }

  return { ok: true, value: fieldCheck.value };
}

/**
 * Deterministically transform `src/data/realCatalog.ts` source text in memory
 * using the TypeScript AST so only the exact targeted opportunity fields and
 * evidence items change.
 */
export function transformRealCatalogSource(
  sourceText: string,
  proposal: CatalogUpdateProposal,
  entries: readonly BatchCheckableEntry[],
):
  | { readonly ok: true; readonly updatedSource: string }
  | { readonly ok: false; readonly errors: readonly AuditError[] } {
  const normalizedSource = sourceText.replace(/\r\n/g, '\n');
  const sourceFile = ts.createSourceFile(
    DEFAULT_REAL_CATALOG_REL_PATH,
    normalizedSource,
    ts.ScriptTarget.Latest,
    true,
  );
  const oppArray = findOpportunitiesArray(sourceFile);
  if (oppArray === undefined) {
    return {
      ok: false,
      errors: [
        {
          path: DEFAULT_REAL_CATALOG_REL_PATH,
          message: 'Could not locate REAL_CATALOG_RAW.opportunities array in realCatalog.ts.',
        },
      ],
    };
  }

  const errors: AuditError[] = [];
  const edits: TextSpanEdit[] = [];

  const grouped = new Map<string, FieldUpdateProposalItem[]>();
  for (const change of proposal.changes) {
    const list = grouped.get(change.opportunityId) ?? [];
    list.push(change);
    grouped.set(change.opportunityId, list);
  }

  const orderedOpps = [...grouped.entries()]
    .map(([oppId, changes]) => {
      const found = findOpportunityObject(oppArray, oppId);
      return { oppId, changes, found };
    })
    .sort((a, b) => (a.found?.index ?? 0) - (b.found?.index ?? 0));

  for (const { oppId, changes, found } of orderedOpps) {
    if (found === undefined) {
      errors.push({
        path: oppId,
        message: `Opportunity "${oppId}" not found in REAL_CATALOG_RAW AST.`,
      });
      continue;
    }

    const oppNode = found.node;
    const entry = entries.find((e) => e.opportunity.id === oppId);
    if (entry === undefined) {
      errors.push({ path: oppId, message: `Opportunity "${oppId}" missing from real entries.` });
      continue;
    }

    const sortedChanges = [...changes].sort(
      (a, b) =>
        REVERIFIABLE_CLAIM_FIELDS.indexOf(a.claimField) -
        REVERIFIABLE_CLAIM_FIELDS.indexOf(b.claimField),
    );

    const touchedRawFields = new Set<string>();
    const newEvidenceBlocks: string[] = [];
    let revokeNeedsStatusDowngrade: FieldUpdateProposalItem | null = null;

    for (const change of sortedChanges) {
      const rawField = mapClaimFieldToCatalogProperty(change.claimField);
      touchedRawFields.add(rawField);
      touchedRawFields.add(change.claimField);

      if (change.action === 'revoke') {
        continue;
      }

      if (
        change.claimField === 'rights' &&
        change.proposedStatus === 'verified' &&
        change.proposedEvidence?.excerpt != null
      ) {
        const normalized = normalizeRealRightsValue(
          entry.opportunity,
          change.proposedEvidence.excerpt,
        );
        if (normalized === undefined) {
          errors.push({
            path: `${oppId}.rights`,
            message:
              'Verified rights excerpt does not yield structured unavailableRights via normalizeRealRightsValue.',
          });
          continue;
        }
      }

      const extracted = extractCatalogValueForChange(change);
      if (!extracted.ok) {
        errors.push({ path: `${oppId}.${change.claimField}`, message: extracted.error });
        continue;
      }

      const prevVal =
        change.claimField === 'rights'
          ? entry.opportunity.rightsSummary
          : change.previousEvidence.value;
      if (JSON.stringify(extracted.value) !== JSON.stringify(prevVal)) {
        const propNode = findProperty(oppNode, rawField);
        if (propNode === undefined) {
          errors.push({
            path: `${oppId}.${rawField}`,
            message: `Property "${rawField}" not found on opportunity AST node.`,
          });
          continue;
        }
        const indent = getLineIndent(normalizedSource, propNode.getStart(sourceFile));
        edits.push({
          start: propNode.initializer.getStart(sourceFile),
          end: propNode.initializer.getEnd(),
          replacement: formatTsLiteral(extracted.value, indent),
        });
      }
    }

    const evidenceProp = findProperty(oppNode, 'evidence');
    if (evidenceProp === undefined || !ts.isArrayLiteralExpression(evidenceProp.initializer)) {
      errors.push({
        path: `${oppId}.evidence`,
        message: 'Could not locate evidence array literal on opportunity AST node.',
      });
      continue;
    }

    const evArray = evidenceProp.initializer;
    const evPropIndent = getLineIndent(normalizedSource, evidenceProp.getStart(sourceFile));
    const itemIndent = `${evPropIndent}  `;
    const keptEvidenceTexts: string[] = [];

    for (const elem of evArray.elements) {
      if (!ts.isObjectLiteralExpression(elem)) {
        keptEvidenceTexts.push(normalizedSource.slice(elem.getStart(sourceFile), elem.getEnd()));
        continue;
      }

      const cfProp = findProperty(elem, 'claimFields');
      if (cfProp === undefined || !ts.isArrayLiteralExpression(cfProp.initializer)) {
        keptEvidenceTexts.push(
          `${itemIndent}${normalizedSource.slice(elem.getStart(sourceFile), elem.getEnd())}`,
        );
        continue;
      }

      const existingFields = cfProp.initializer.elements
        .filter((e): e is ts.StringLiteral => ts.isStringLiteral(e))
        .map((e) => e.text);

      const hasTouched = existingFields.some((f) => touchedRawFields.has(f));
      if (!hasTouched) {
        keptEvidenceTexts.push(
          `${itemIndent}${normalizedSource.slice(elem.getStart(sourceFile), elem.getEnd())}`,
        );
        continue;
      }

      const remainingFields = existingFields.filter((f) => !touchedRawFields.has(f));
      if (remainingFields.length === 0) {
        continue;
      }

      const elemStart = elem.getStart(sourceFile);
      const cfStart = cfProp.initializer.getStart(sourceFile) - elemStart;
      const cfEnd = cfProp.initializer.getEnd() - elemStart;
      const elemRaw = normalizedSource.slice(elemStart, elem.getEnd());
      const nextCfText = `[${remainingFields.map((f) => escapeTsString(f)).join(', ')}]`;
      const updatedElem = elemRaw.slice(0, cfStart) + nextCfText + elemRaw.slice(cfEnd);
      keptEvidenceTexts.push(`${itemIndent}${updatedElem}`);
    }

    for (const change of sortedChanges) {
      if (change.action === 'revoke') {
        revokeNeedsStatusDowngrade = change;
        continue;
      }
      const rawField = mapClaimFieldToCatalogProperty(change.claimField);
      newEvidenceBlocks.push(formatSourceEvidenceBlock(change, rawField, itemIndent));
    }

    const finalEvidenceBlocks = [...keptEvidenceTexts, ...newEvidenceBlocks];

    let targetRecordVerificationStatus: string | null = null;
    if (finalEvidenceBlocks.length === 0 && revokeNeedsStatusDowngrade !== null) {
      const inner = `${itemIndent}  `;
      const rev = revokeNeedsStatusDowngrade;
      const rawField = mapClaimFieldToCatalogProperty(rev.claimField);
      finalEvidenceBlocks.push(
        [
          `${itemIndent}{`,
          `${inner}sourceId: ${escapeTsString(deterministicSourceId(rev.opportunityId, rev.claimField).replace(/-reverified$/, '-revoked'))},`,
          `${inner}sourceUrl: ${escapeTsString(rev.previousEvidence.sourceUrl ?? entry.opportunity.officialSubmissionUrl)},`,
          `${inner}sourceType: ${escapeTsString(rev.previousEvidence.sourceType ?? 'official_guidelines')},`,
          `${inner}retrievedAt: ${escapeTsString(rev.verifiedAt)},`,
          `${inner}claimFields: [${escapeTsString(rawField)}],`,
          `${inner}verificationMethod: 'Revoked via Catalog Update Proposal',`,
          `${inner}excerpt: ${escapeTsString(`REVOKED: ${rev.reason}`)},`,
          `${itemIndent}}`,
        ].join('\n'),
      );
      targetRecordVerificationStatus = rev.proposedStatus;
    } else if (sortedChanges.some((c) => c.proposedStatus === 'disputed')) {
      targetRecordVerificationStatus = 'disputed';
    } else if (
      entry.opportunity.verificationStatus === 'disputed' &&
      sortedChanges.some((c) => c.previousStatus === 'disputed' && c.proposedStatus === 'verified')
    ) {
      const currentFieldStates = inspectOpportunityFieldStates(entry, proposal.asOf, 90);
      const remainingDisputed = currentFieldStates.filter((fs) => {
        if (fs.verificationStatus !== 'disputed') return false;
        const resolvedByChange = sortedChanges.find(
          (c) => c.claimField === fs.claimField && c.proposedStatus === 'verified',
        );
        return resolvedByChange === undefined;
      });
      if (remainingDisputed.length === 0) {
        targetRecordVerificationStatus = 'verified';
      }
    }

    if (
      targetRecordVerificationStatus !== null &&
      targetRecordVerificationStatus !== entry.opportunity.verificationStatus
    ) {
      const verStatusProp = findProperty(oppNode, 'verificationStatus');
      if (verStatusProp !== undefined) {
        edits.push({
          start: verStatusProp.initializer.getStart(sourceFile),
          end: verStatusProp.initializer.getEnd(),
          replacement: escapeTsString(targetRecordVerificationStatus),
        });
      }
    }

    const replacementEvArray = `[\n${finalEvidenceBlocks.map((block) => `${block},`).join('\n')}\n${evPropIndent}]`;
    edits.push({
      start: evArray.getStart(sourceFile),
      end: evArray.getEnd(),
      replacement: replacementEvArray,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const applied = applySpanEdits(normalizedSource, edits);
  if (!applied.ok) {
    return {
      ok: false,
      errors: [{ path: DEFAULT_REAL_CATALOG_REL_PATH, message: applied.error }],
    };
  }

  const integrity = verifyTransformedRealCatalog(applied.text, proposal, entries);
  if (!integrity.ok) {
    return { ok: false, errors: integrity.errors };
  }

  return { ok: true, updatedSource: applied.text };
}

function collectTopLevelStringConstants(sourceFile: ts.SourceFile): ReadonlyMap<string, string> {
  const constants = new Map<string, string>();
  for (const stmt of sourceFile.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (
        ts.isIdentifier(decl.name) &&
        decl.initializer !== undefined &&
        ts.isStringLiteral(decl.initializer)
      ) {
        constants.set(decl.name.text, decl.initializer.text);
      }
    }
  }
  return constants;
}

function evalAstExpression(
  node: ts.Expression,
  constants: ReadonlyMap<string, string>,
): { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly error: string } {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return { ok: true, value: node.text };
  }
  if (ts.isNumericLiteral(node)) {
    return { ok: true, value: Number(node.text) };
  }
  if (node.kind === ts.SyntaxKind.TrueKeyword) return { ok: true, value: true };
  if (node.kind === ts.SyntaxKind.FalseKeyword) return { ok: true, value: false };
  if (node.kind === ts.SyntaxKind.NullKeyword) return { ok: true, value: null };
  if (
    ts.isPrefixUnaryExpression(node) &&
    node.operator === ts.SyntaxKind.MinusToken &&
    ts.isNumericLiteral(node.operand)
  ) {
    return { ok: true, value: -Number(node.operand.text) };
  }
  if (ts.isIdentifier(node)) {
    const constantVal = constants.get(node.text);
    if (constantVal !== undefined) return { ok: true, value: constantVal };
    return { ok: false, error: `Unsupported identifier "${node.text}" in REAL_CATALOG_RAW AST.` };
  }
  if (ts.isArrayLiteralExpression(node)) {
    const out: unknown[] = [];
    for (const elem of node.elements) {
      const res = evalAstExpression(elem, constants);
      if (!res.ok) return res;
      out.push(res.value);
    }
    return { ok: true, value: out };
  }
  if (ts.isObjectLiteralExpression(node)) {
    const out: Record<string, unknown> = {};
    for (const prop of node.properties) {
      if (!ts.isPropertyAssignment(prop)) {
        return { ok: false, error: 'Unsupported non-property-assignment in REAL_CATALOG_RAW AST.' };
      }
      const key = getPropertyName(prop);
      if (key === null) {
        return { ok: false, error: 'Unsupported computed property name in REAL_CATALOG_RAW AST.' };
      }
      const res = evalAstExpression(prop.initializer, constants);
      if (!res.ok) return res;
      out[key] = res.value;
    }
    return { ok: true, value: out };
  }
  return {
    ok: false,
    error: `Unsupported AST expression kind (${ts.SyntaxKind[node.kind]}) in REAL_CATALOG_RAW.`,
  };
}

/**
 * Post-transform integrity gate:
 * 1. Verifies `updatedSource` parses cleanly with zero TypeScript syntax errors.
 * 2. Evaluates `REAL_CATALOG_RAW` purely from AST nodes and runs the canonical
 *    `validateCatalog()` domain validator.
 * 3. Confirms zero opportunities were deleted, untouched opportunities are
 *    byte-for-byte identical, and untouched fields on modified opportunities
 *    were preserved.
 */
function verifyTransformedRealCatalog(
  updatedSource: string,
  proposal: CatalogUpdateProposal,
  baselineEntries: readonly BatchCheckableEntry[],
): { readonly ok: true } | { readonly ok: false; readonly errors: readonly AuditError[] } {
  const parsedFile = ts.createSourceFile(
    DEFAULT_REAL_CATALOG_REL_PATH,
    updatedSource,
    ts.ScriptTarget.Latest,
    true,
  );
  const parseDiagnostics = (
    parsedFile as ts.SourceFile & { readonly parseDiagnostics?: readonly ts.Diagnostic[] }
  ).parseDiagnostics;
  if (parseDiagnostics !== undefined && parseDiagnostics.length > 0) {
    return {
      ok: false,
      errors: parseDiagnostics.map((d) => ({
        path: `${DEFAULT_REAL_CATALOG_REL_PATH}.syntax`,
        message: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
      })),
    };
  }

  let rawCatalogInit: ts.Expression | undefined;
  for (const stmt of parsedFile.statements) {
    if (!ts.isVariableStatement(stmt)) continue;
    for (const decl of stmt.declarationList.declarations) {
      if (ts.isIdentifier(decl.name) && decl.name.text === 'REAL_CATALOG_RAW') {
        rawCatalogInit = decl.initializer;
      }
    }
  }
  if (rawCatalogInit === undefined) {
    return {
      ok: false,
      errors: [
        {
          path: DEFAULT_REAL_CATALOG_REL_PATH,
          message: 'Post-transform check failed: REAL_CATALOG_RAW declaration missing.',
        },
      ],
    };
  }

  const constants = collectTopLevelStringConstants(parsedFile);
  const evalResult = evalAstExpression(rawCatalogInit, constants);
  if (!evalResult.ok) {
    return {
      ok: false,
      errors: [{ path: DEFAULT_REAL_CATALOG_REL_PATH, message: evalResult.error }],
    };
  }

  const catalogCheck = validateCatalog(evalResult.value);
  if (!catalogCheck.ok) {
    return {
      ok: false,
      errors: catalogCheck.errors.map((err) => ({
        path: `postTransform.${err.path}`,
        message: err.message,
      })),
    };
  }

  const updatedOpps = catalogCheck.value.opportunities;
  if (updatedOpps.length !== baselineEntries.length) {
    return {
      ok: false,
      errors: [
        {
          path: 'postTransform.opportunities',
          message: `Opportunity count changed unexpectedly (${baselineEntries.length} -> ${updatedOpps.length}).`,
        },
      ],
    };
  }

  const touchedByOpp = new Map<string, Set<string>>();
  for (const change of proposal.changes) {
    const set = touchedByOpp.get(change.opportunityId) ?? new Set<string>();
    set.add(mapClaimFieldToCatalogProperty(change.claimField));
    touchedByOpp.set(change.opportunityId, set);
  }

  const errors: AuditError[] = [];
  for (let i = 0; i < baselineEntries.length; i += 1) {
    const before = baselineEntries[i]!.opportunity;
    const after = updatedOpps[i]!;
    if (before.id !== after.id) {
      errors.push({
        path: `postTransform.opportunities[${i}].id`,
        message: `Opportunity order/id mismatch: expected "${before.id}", got "${after.id}".`,
      });
      continue;
    }

    const touchedFields = touchedByOpp.get(before.id);
    if (touchedFields === undefined) {
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        errors.push({
          path: `postTransform.${before.id}`,
          message: `Untouched opportunity "${before.id}" was unexpectedly modified.`,
        });
      }
      continue;
    }

    const allDataFields = [
      'publisher',
      'title',
      'opportunityType',
      'status',
      'genres',
      'languages',
      'deadline',
      'wordCount',
      'fee',
      'simultaneousSubmissions',
      'previouslyPublished',
      'aiPolicy',
      'rightsSummary',
      'officialSubmissionUrl',
      'lastVerifiedAt',
      'submissionRequirementsSummary',
    ] as const;

    for (const field of allDataFields) {
      if (touchedFields.has(field)) continue;
      if (JSON.stringify(before[field]) !== JSON.stringify(after[field])) {
        errors.push({
          path: `postTransform.${before.id}.${field}`,
          message: `Untouched field "${field}" on "${before.id}" was unexpectedly modified.`,
        });
      }
    }
  }

  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}

/**
 * Pure deterministic LCS-based Git unified diff generator (3 lines of context).
 * Produces byte-for-byte identical output across macOS, Linux, and Windows.
 */
export function computeUnifiedDiff(
  oldText: string,
  newText: string,
  posixRelPath: string,
  contextLines = 3,
): string {
  const normOld = oldText.replace(/\r\n/g, '\n');
  const normNew = newText.replace(/\r\n/g, '\n');
  if (normOld === normNew) return '';

  const oldLines = normOld.endsWith('\n') ? normOld.slice(0, -1).split('\n') : normOld.split('\n');
  const newLines = normNew.endsWith('\n') ? normNew.slice(0, -1).split('\n') : normNew.split('\n');

  let prefix = 0;
  while (
    prefix < oldLines.length &&
    prefix < newLines.length &&
    oldLines[prefix] === newLines[prefix]
  ) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < oldLines.length - prefix &&
    suffix < newLines.length - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const midOld = oldLines.slice(prefix, oldLines.length - suffix);
  const midNew = newLines.slice(prefix, newLines.length - suffix);
  const m = midOld.length;
  const n = midNew.length;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      if (midOld[i] === midNew[j]) {
        dp[i]![j] = dp[i + 1]![j + 1]! + 1;
      } else {
        dp[i]![j] = Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
      }
    }
  }

  type DiffOp = {
    readonly kind: ' ' | '-' | '+';
    readonly line: string;
    readonly oldLineNo: number;
    readonly newLineNo: number;
  };

  const ops: DiffOp[] = [];
  for (let k = 0; k < prefix; k += 1) {
    ops.push({ kind: ' ', line: oldLines[k]!, oldLineNo: k + 1, newLineNo: k + 1 });
  }

  let i = 0;
  let j = 0;
  let oldNo = prefix + 1;
  let newNo = prefix + 1;
  while (i < m && j < n) {
    if (midOld[i] === midNew[j]) {
      ops.push({ kind: ' ', line: midOld[i]!, oldLineNo: oldNo, newLineNo: newNo });
      i += 1;
      j += 1;
      oldNo += 1;
      newNo += 1;
    } else if (dp[i + 1]![j]! >= dp[i]![j + 1]!) {
      ops.push({ kind: '-', line: midOld[i]!, oldLineNo: oldNo, newLineNo: newNo });
      i += 1;
      oldNo += 1;
    } else {
      ops.push({ kind: '+', line: midNew[j]!, oldLineNo: oldNo, newLineNo: newNo });
      j += 1;
      newNo += 1;
    }
  }
  while (i < m) {
    ops.push({ kind: '-', line: midOld[i]!, oldLineNo: oldNo, newLineNo: newNo });
    i += 1;
    oldNo += 1;
  }
  while (j < n) {
    ops.push({ kind: '+', line: midNew[j]!, oldLineNo: oldNo, newLineNo: newNo });
    j += 1;
    newNo += 1;
  }

  for (let k = 0; k < suffix; k += 1) {
    const line = oldLines[oldLines.length - suffix + k]!;
    ops.push({ kind: ' ', line, oldLineNo: oldNo, newLineNo: newNo });
    oldNo += 1;
    newNo += 1;
  }

  const changeIndices: number[] = [];
  ops.forEach((op, idx) => {
    if (op.kind !== ' ') changeIndices.push(idx);
  });
  if (changeIndices.length === 0) return '';

  const hunks: { start: number; end: number }[] = [];
  for (const idx of changeIndices) {
    const start = Math.max(0, idx - contextLines);
    const end = Math.min(ops.length - 1, idx + contextLines);
    const last = hunks[hunks.length - 1];
    if (last !== undefined && start <= last.end + 1) {
      last.end = Math.max(last.end, end);
    } else {
      hunks.push({ start, end });
    }
  }

  const headerPath = toPosixPath(posixRelPath);
  const outLines: string[] = [
    `diff --git a/${headerPath} b/${headerPath}`,
    `--- a/${headerPath}`,
    `+++ b/${headerPath}`,
  ];

  for (const hunk of hunks) {
    const slice = ops.slice(hunk.start, hunk.end + 1);
    const oldStart = slice[0]?.oldLineNo ?? 1;
    const newStart = slice[0]?.newLineNo ?? 1;
    const oldCount = slice.filter((op) => op.kind !== '+').length;
    const newCount = slice.filter((op) => op.kind !== '-').length;
    outLines.push(`@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`);
    for (const op of slice) {
      outLines.push(`${op.kind}${op.line}`);
    }
  }

  return `${outLines.join('\n')}\n`;
}

/**
 * End-to-end deterministic proposal validation and Git unified diff generation
 * against `src/data/realCatalog.ts`. Strictly read-only (never writes files).
 */
export function generateCatalogProposalDiff(input: {
  readonly rawProposalJson: string;
  readonly realCatalogSource: string;
}): ProposalDiffResult {
  if (input.rawProposalJson.trim() === '') {
    return {
      ok: false,
      errors: [{ path: 'input', message: 'Proposal JSON file is empty.' }],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(input.rawProposalJson);
  } catch {
    return {
      ok: false,
      errors: [{ path: 'json', message: 'Malformed JSON syntax in proposal file.' }],
    };
  }

  try {
    assertNoManuscriptInExport(parsed);
  } catch (err) {
    return {
      ok: false,
      errors: [
        {
          path: 'privacy',
          message: err instanceof Error ? err.message : 'Forbidden manuscript content detected.',
        },
      ],
    };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      errors: [{ path: 'root', message: 'Expected a JSON object proposal.' }],
    };
  }

  const root = parsed as Record<string, unknown>;
  if (root['catalogKind'] === 'synthetic_demo') {
    return {
      ok: false,
      errors: [
        {
          path: 'catalogKind',
          message:
            'Synthetic demo proposals are rejected and cannot target the real publisher catalog (src/data/realCatalog.ts).',
        },
      ],
    };
  }

  const realCatalogResult = loadRealCatalog();
  if (!realCatalogResult.ok) {
    return {
      ok: false,
      errors: realCatalogResult.errors.map((e) => ({
        path: `realCatalog.${e.path}`,
        message: e.message,
      })),
    };
  }

  const realEntries = buildRealCheckableEntries(realCatalogResult.value.opportunities);
  const proposalAsOf = typeof root['asOf'] === 'string' ? root['asOf'] : '';
  const validated = validateCatalogUpdateProposal(parsed, realEntries, proposalAsOf, 90);
  if (!validated.ok) {
    return { ok: false, errors: validated.errors };
  }

  const proposal = validated.value;
  if (proposal.catalogKind !== 'verified_live') {
    return {
      ok: false,
      errors: [
        {
          path: 'catalogKind',
          message: 'Only verified_live proposals may target src/data/realCatalog.ts.',
        },
      ],
    };
  }

  const transformed = transformRealCatalogSource(input.realCatalogSource, proposal, realEntries);
  if (!transformed.ok) {
    return { ok: false, errors: transformed.errors };
  }

  const unifiedDiff = computeUnifiedDiff(
    input.realCatalogSource,
    transformed.updatedSource,
    DEFAULT_REAL_CATALOG_REL_PATH,
  );

  const opportunityIds = [...new Set(proposal.changes.map((c) => c.opportunityId))].sort();
  const claimFields = [...new Set(proposal.changes.map((c) => c.claimField))].sort(
    (a, b) => REVERIFIABLE_CLAIM_FIELDS.indexOf(a) - REVERIFIABLE_CLAIM_FIELDS.indexOf(b),
  );

  let addCount = 0;
  let replaceCount = 0;
  let revokeCount = 0;
  for (const change of proposal.changes) {
    if (change.action === 'add') addCount += 1;
    else if (change.action === 'replace') replaceCount += 1;
    else revokeCount += 1;
  }

  return {
    ok: true,
    proposal,
    updatedSource: transformed.updatedSource,
    unifiedDiff,
    summary: {
      proposalId: proposal.proposalId,
      catalogKind: proposal.catalogKind,
      opportunityCount: opportunityIds.length,
      opportunityIds,
      claimFields,
      actionCounts: {
        add: addCount,
        replace: replaceCount,
        revoke: revokeCount,
      },
      validationStatus: 'PASSED',
    },
  };
}
