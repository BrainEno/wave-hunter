/**
 * Unit + real CLI process-level tests for Catalog Update Proposal -> Git Diff
 * generation (`src/audit/proposalDiff.ts` + `scripts/apply-catalog-proposal.mjs`).
 *
 * Covers deterministic AST editing, field/record isolation, structured rights
 * preservation, revoke behavior, stale/tampered/synthetic/manuscript rejection,
 * cross-platform path validation, real CLI process execution, static catalog
 * immutability (SHA-256 verification), and real `git apply --check` validation.
 */

import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadDemoCatalog } from '../data/demoCatalog';
import { buildDemoCheckableEntries } from '../data/demoEvidence';
import { buildRealCheckableEntries, loadRealCatalog } from '../data/realCatalog';
import {
  DEFAULT_REAL_CATALOG_REL_PATH,
  generateCatalogProposalDiff,
  toPosixPath,
  validateSafeCliPath,
} from './proposalDiff';
import {
  buildCatalogUpdateProposal,
  inspectOpportunityFieldStates,
  serializeUpdateProposalJson,
} from './reverification';

const REPO_ROOT = process.cwd();
const REAL_CATALOG_PATH = path.join(REPO_ROOT, DEFAULT_REAL_CATALOG_REL_PATH);
const REAL_CATALOG_SOURCE = fs.readFileSync(REAL_CATALOG_PATH, 'utf8');
const CLI_SCRIPT_PATH = path.join(REPO_ROOT, 'scripts', 'apply-catalog-proposal.mjs');
const AS_OF = '2026-12-22T12:00:00Z';

function loadReal() {
  const res = loadRealCatalog();
  if (!res.ok) throw new Error('Expected real catalog to validate');
  return {
    catalog: res.value,
    entries: buildRealCheckableEntries(res.value.opportunities),
  };
}

function sha256(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function buildOneStoryFeeProposalJson(): string {
  const { catalog, entries } = loadReal();
  const res = buildCatalogUpdateProposal({
    catalogKind: catalog.provenance.kind,
    entries,
    asOf: AS_OF,
    maxEvidenceAgeDays: 90,
    drafts: [
      {
        opportunityId: 'real-one-story',
        claimField: 'fee',
        action: 'replace',
        sourceUrl: 'https://www.one-story.com/about/submit/',
        excerpt: 'There is no fee to submit literary fiction to One Story.',
        sourceType: 'official_guidelines',
        verifiedAt: AS_OF,
        targetStatus: 'verified',
        reason: 'Re-verified zero reading fee on official One Story submit page.',
        confirmedByUser: true,
      },
    ],
  });
  if (!res.ok) throw new Error(`Expected valid proposal: ${JSON.stringify(res.errors)}`);
  return serializeUpdateProposalJson(res.value);
}

describe('Catalog Proposal Diff Engine (AST + Determinism + Isolation)', () => {
  it('1 & 2. valid proposal generates deterministic unified diff identical across repeated runs', () => {
    const rawProposalJson = buildOneStoryFeeProposalJson();

    const first = generateCatalogProposalDiff({
      rawProposalJson,
      realCatalogSource: REAL_CATALOG_SOURCE,
    });
    const second = generateCatalogProposalDiff({
      rawProposalJson,
      realCatalogSource: REAL_CATALOG_SOURCE,
    });

    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;

    expect(first.summary.validationStatus).toBe('PASSED');
    expect(first.summary.opportunityCount).toBe(1);
    expect(first.summary.claimFields).toEqual(['fee']);
    expect(first.summary.actionCounts).toEqual({ add: 0, replace: 1, revoke: 0 });
    expect(first.unifiedDiff).toContain(
      'diff --git a/src/data/realCatalog.ts b/src/data/realCatalog.ts',
    );
    expect(first.unifiedDiff).toContain('ev-one-story-fee-reverified');
    expect(first.unifiedDiff).toBe(second.unifiedDiff);
    expect(first.updatedSource).toBe(second.updatedSource);
  });

  it('3 & 4. updates only the targeted field without altering other fields or other opportunities', () => {
    const { catalog, entries } = loadReal();
    const uncanny = entries.find((e) => e.opportunity.id === 'real-uncanny-magazine')!;
    const feeState = inspectOpportunityFieldStates(uncanny, AS_OF, 90).find(
      (f) => f.claimField === 'fee',
    )!;
    expect(feeState.verificationStatus).toBe('missing');

    const res = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: 'real-uncanny-magazine',
          claimField: 'fee',
          action: 'add',
          sourceUrl: 'https://www.uncannymagazine.com/submissions/',
          excerpt: 'Uncanny Magazine charges no submission fee.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Confirmed zero reading fee.',
          confirmedByUser: true,
          proposedValue: { kind: 'known', amount: 0, currency: 'USD' },
        },
      ],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const diffRes = generateCatalogProposalDiff({
      rawProposalJson: serializeUpdateProposalJson(res.value),
      realCatalogSource: REAL_CATALOG_SOURCE,
    });
    expect(diffRes.ok).toBe(true);
    if (!diffRes.ok) return;

    // Fee property & evidence updated on real-uncanny-magazine
    expect(diffRes.unifiedDiff).toContain("-      fee: { kind: 'unknown' },");
    expect(diffRes.unifiedDiff).toContain(
      "+      fee: { amount: 0, currency: 'USD', kind: 'known' },",
    );
    expect(diffRes.unifiedDiff).toContain(
      "+          sourceId: 'ev-uncanny-magazine-fee-reverified',",
    );

    // Unrelated fields on real-uncanny-magazine (e.g. aiPolicy, wordCount) untouched in diff
    expect(diffRes.unifiedDiff).not.toContain('-      aiPolicy:');
    expect(diffRes.unifiedDiff).not.toContain('-      wordCount:');

    // Other opportunities (e.g. real-apex-magazine, real-one-story) untouched in diff
    expect(diffRes.unifiedDiff).not.toContain('real-apex-magazine');
    expect(diffRes.unifiedDiff).not.toContain('real-one-story');
  });

  it('5. rights update preserves structured rightsSummary and official rights excerpt', () => {
    const { catalog, entries } = loadReal();
    const res = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: 'real-one-story',
          claimField: 'rights',
          action: 'replace',
          sourceUrl: 'https://www.one-story.com/about/submit/',
          excerpt: 'One Story buys First North American Serial Rights.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Re-verified First North American Serial Rights clause.',
          confirmedByUser: true,
        },
      ],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const diffRes = generateCatalogProposalDiff({
      rawProposalJson: serializeUpdateProposalJson(res.value),
      realCatalogSource: REAL_CATALOG_SOURCE,
    });
    expect(diffRes.ok).toBe(true);
    if (!diffRes.ok) return;

    expect(diffRes.unifiedDiff).toContain("claimFields: ['rightsSummary']");
    expect(diffRes.unifiedDiff).toContain('First North American Serial Rights');
  });

  it('6. revoke removes old verified claimField evidence instead of leaving stale verified evidence', () => {
    const { catalog, entries } = loadReal();
    const res = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: 'real-one-story',
          claimField: 'fee',
          action: 'revoke',
          sourceUrl: '',
          excerpt: '',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'stale',
          reason: 'Fee policy temporarily removed from website.',
          confirmedByUser: true,
        },
      ],
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const diffRes = generateCatalogProposalDiff({
      rawProposalJson: serializeUpdateProposalJson(res.value),
      realCatalogSource: REAL_CATALOG_SOURCE,
    });
    expect(diffRes.ok).toBe(true);
    if (!diffRes.ok) return;

    expect(diffRes.summary.actionCounts).toEqual({ add: 0, replace: 0, revoke: 1 });
    // The revoked `fee` claimField is removed from real-one-story's evidence in the diff.
    expect(diffRes.unifiedDiff).toMatch(/-.*'fee'/);
    expect(diffRes.unifiedDiff).not.toContain('ev-one-story-fee-reverified');
  });

  it('7-12. rejects stale previousEvidence, duplicate fields, unknown opportunityId, synthetic_demo, manuscript content, and malformed JSON', () => {
    const validRaw = buildOneStoryFeeProposalJson();
    const validObj = JSON.parse(validRaw) as Record<string, unknown>;
    const validChange = (validObj['changes'] as Record<string, unknown>[])[0]!;

    // 7. Stale previousEvidence mismatch
    const staleProposal = structuredClone(validObj);
    (
      (staleProposal['changes'] as Record<string, unknown>[])[0]!['previousEvidence'] as Record<
        string,
        unknown
      >
    )['excerpt'] = 'OUTDATED EXCERPT';
    const staleRes = generateCatalogProposalDiff({
      rawProposalJson: JSON.stringify(staleProposal),
      realCatalogSource: REAL_CATALOG_SOURCE,
    });
    expect(staleRes.ok).toBe(false);

    // 8. Duplicate opportunityId + claimField
    const dupRes = generateCatalogProposalDiff({
      rawProposalJson: JSON.stringify({
        ...validObj,
        changes: [validChange, structuredClone(validChange)],
      }),
      realCatalogSource: REAL_CATALOG_SOURCE,
    });
    expect(dupRes.ok).toBe(false);

    // 9. Unknown opportunityId
    const unknownOppRes = generateCatalogProposalDiff({
      rawProposalJson: JSON.stringify({
        ...validObj,
        changes: [{ ...validChange, opportunityId: 'real-nonexistent-journal' }],
      }),
      realCatalogSource: REAL_CATALOG_SOURCE,
    });
    expect(unknownOppRes.ok).toBe(false);

    // 10. synthetic_demo proposal rejected
    const demoCat = loadDemoCatalog();
    if (!demoCat.ok) throw new Error('Expected demo catalog');
    const demoEntries = buildDemoCheckableEntries(demoCat.value.opportunities);
    const demoProp = buildCatalogUpdateProposal({
      catalogKind: 'synthetic_demo',
      entries: demoEntries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: demoEntries[0]!.opportunity.id,
          claimField: 'fee',
          action: 'replace',
          sourceUrl: 'https://demo.example.org/submit',
          excerpt: 'No fee to submit.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Demo test',
          confirmedByUser: true,
        },
      ],
    });
    expect(demoProp.ok).toBe(true);
    if (demoProp.ok) {
      const synthRes = generateCatalogProposalDiff({
        rawProposalJson: serializeUpdateProposalJson(demoProp.value),
        realCatalogSource: REAL_CATALOG_SOURCE,
      });
      expect(synthRes.ok).toBe(false);
      if (!synthRes.ok) {
        expect(synthRes.errors[0]?.path).toBe('catalogKind');
      }
    }

    // 11. Manuscript content rejected
    const manuscriptRes = generateCatalogProposalDiff({
      rawProposalJson: JSON.stringify({ ...validObj, manuscriptText: 'Private story draft' }),
      realCatalogSource: REAL_CATALOG_SOURCE,
    });
    expect(manuscriptRes.ok).toBe(false);

    // 12. Malformed JSON rejected
    const malformedRes = generateCatalogProposalDiff({
      rawProposalJson: '{not valid json',
      realCatalogSource: REAL_CATALOG_SOURCE,
    });
    expect(malformedRes.ok).toBe(false);
  });

  it('16. normalizes Windows and POSIX paths consistently and rejects path traversal / protected targets', () => {
    expect(toPosixPath('src\\data\\realCatalog.ts')).toBe('src/data/realCatalog.ts');
    expect(toPosixPath('src/data/realCatalog.ts')).toBe('src/data/realCatalog.ts');

    const traversalPosix = validateSafeCliPath('../secret.json', {
      repoRoot: REPO_ROOT,
      mode: 'input',
    });
    expect(traversalPosix.ok).toBe(false);

    const traversalWin = validateSafeCliPath('..\\secret.json', {
      repoRoot: REPO_ROOT,
      mode: 'input',
    });
    expect(traversalWin.ok).toBe(false);

    const targetCatalog = validateSafeCliPath('src/data/realCatalog.ts', {
      repoRoot: REPO_ROOT,
      mode: 'output',
    });
    expect(targetCatalog.ok).toBe(false);

    const targetCatalogWin = validateSafeCliPath('src\\data\\realCatalog.ts', {
      repoRoot: REPO_ROOT,
      mode: 'output',
    });
    expect(targetCatalogWin.ok).toBe(false);

    const targetRuntime = validateSafeCliPath('public/runtime/evil.patch', {
      repoRoot: REPO_ROOT,
      mode: 'output',
    });
    expect(targetRuntime.ok).toBe(false);
  });
});

describe('Real CLI Process Execution (`scripts/apply-catalog-proposal.mjs`)', () => {
  it('14 & 15. runs CLI end-to-end, leaves src/data/realCatalog.ts untouched (SHA-256), and emits a patch verified by `git apply --check`', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wavehunter-proposal-cli-'));
    const proposalPath = path.join(tmpDir, 'proposal.json');
    const patchPath = path.join(tmpDir, 'proposal.patch');

    try {
      const beforeHash = sha256(fs.readFileSync(REAL_CATALOG_PATH, 'utf8'));
      fs.writeFileSync(proposalPath, buildOneStoryFeeProposalJson(), 'utf8');

      // Run real Node CLI process with --input and --output
      const stdout = execFileSync(
        process.execPath,
        [CLI_SCRIPT_PATH, '--input', proposalPath, '--output', patchPath],
        { cwd: REPO_ROOT, encoding: 'utf8' },
      );

      expect(stdout).toContain('Proposal ID:');
      expect(stdout).toContain('Opportunities Affected: 1 (real-one-story)');
      expect(stdout).toContain('Claim Fields: fee');
      expect(stdout).toContain('Actions: add=0, replace=1, revoke=0');
      expect(stdout).toContain('Validation Result: PASSED');
      expect(stdout).toContain('Static Catalog Modified: false');

      // Verify static catalog file is 100% untouched byte-for-byte
      const afterHash = sha256(fs.readFileSync(REAL_CATALOG_PATH, 'utf8'));
      expect(afterHash).toBe(beforeHash);

      // Verify the generated .patch is accepted by real `git apply --check`!
      const patchText = fs.readFileSync(patchPath, 'utf8');
      expect(patchText).toContain('diff --git a/src/data/realCatalog.ts b/src/data/realCatalog.ts');
      execFileSync('git', ['apply', '--check', patchPath], {
        cwd: REPO_ROOT,
        encoding: 'utf8',
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('fails closed with non-zero exit code when given an invalid proposal or protected --output target', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wavehunter-proposal-cli-fail-'));
    const badPath = path.join(tmpDir, 'bad.json');

    try {
      fs.writeFileSync(badPath, '{malformed', 'utf8');
      expect(() =>
        execFileSync(process.execPath, [CLI_SCRIPT_PATH, '--input', badPath], {
          cwd: REPO_ROOT,
          stdio: 'pipe',
        }),
      ).toThrow();

      const validPath = path.join(tmpDir, 'valid.json');
      fs.writeFileSync(validPath, buildOneStoryFeeProposalJson(), 'utf8');
      expect(() =>
        execFileSync(
          process.execPath,
          [CLI_SCRIPT_PATH, '--input', validPath, '--output', 'src/data/realCatalog.ts'],
          { cwd: REPO_ROOT, stdio: 'pipe' },
        ),
      ).toThrow();
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
