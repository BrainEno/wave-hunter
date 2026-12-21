import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { evaluatePeerGuidelines } from '../agent/peerResult';
import { evaluateEligibility } from '../eligibility/engine';
import { FICTIONAL_NODE_PRESETS, findFictionalNodePreset } from './fixtures';
import {
  deepJsonEqual,
  extractEmbeddedGuidelinesJson,
  generatePublisherNode,
  serializePublisherNode,
  validatePublisherNodeBundle,
  verifyNodeRegeneration,
} from './generator';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');

function readJson(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, 'utf8')) as unknown;
}

describe('publisher-node generator', () => {
  it('generates and validates all three clearly fictional demo nodes deterministically', () => {
    expect(FICTIONAL_NODE_PRESETS).toHaveLength(3);

    for (const preset of FICTIONAL_NODE_PRESETS) {
      const generated = generatePublisherNode(preset.guidelines, preset.config);
      expect(generated.ok).toBe(true);
      if (!generated.ok) continue;

      const bundle = generated.value;
      const report = validatePublisherNodeBundle({
        manifest: bundle.manifest,
        network: bundle.network,
        guidelines: bundle.guidelines,
        links: bundle.links,
      });
      expect(report.ok).toBe(true);
      expect(report.errors).toEqual([]);
      expect(report.checks.every((check) => check.status === 'pass')).toBe(true);

      // Single-source-of-truth contract: regeneration from guidelines.json matches exactly.
      const regenCheck = verifyNodeRegeneration(bundle, preset.config);
      expect(regenCheck.status).toBe('pass');
      expect(regenCheck.detail).toContain('serialized');
      expect(regenCheck.detail).toContain('byte-for-byte');

      // Serialized files are valid JSON and round-trip cleanly.
      const serialized = serializePublisherNode(bundle);
      expect(Object.keys(serialized).sort()).toEqual(
        [
          'agent-manifest.json',
          bundle.files.networkFile,
          'guidelines.json',
          ...(bundle.files.linksFile !== undefined ? [bundle.files.linksFile] : []),
        ].sort(),
      );
      expect(
        deepJsonEqual(JSON.parse(serialized['guidelines.json'] ?? ''), bundle.guidelines),
      ).toBe(true);
      expect(deepJsonEqual(JSON.parse(serialized['agent-manifest.json']), bundle.manifest)).toBe(
        true,
      );
    }
  });

  it('produces identical output when invoked repeatedly (pure determinism)', () => {
    const preset = findFictionalNodePreset('briarwood');
    expect(preset).toBeDefined();
    if (preset === undefined) return;
    const first = generatePublisherNode(preset.guidelines, preset.config);
    const second = generatePublisherNode(preset.guidelines, preset.config);
    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(serializePublisherNode(first.value)).toEqual(serializePublisherNode(second.value));
  });

  it('validates the existing public/fictional-peer interoperability fixture', () => {
    const peerDir = path.join(REPO_ROOT, 'public', 'fictional-peer');
    const report = validatePublisherNodeBundle({
      manifest: readJson(path.join(peerDir, 'agent-manifest.json')),
      network: readJson(path.join(peerDir, 'fictional_publisher.network.json')),
      guidelines: readJson(path.join(peerDir, 'guidelines.json')),
    });
    const statusById = new Map(report.checks.map((check) => [check.id, check.status]));
    expect(statusById.get('manifest-schema')).toBe('pass');
    expect(statusById.get('network-schema')).toBe('pass');
    expect(statusById.get('guidelines-schema')).toBe('pass');
    expect(statusById.get('front-agent-match')).toBe('pass');
    expect(statusById.get('embedded-guidelines-match')).toBe('pass');
    expect(statusById.get('fictional-safeguard')).toBe('pass');
    expect(statusById.get('router-placeholder')).toBe('pass');
    // The pre-existing hand-authored fixture uses the short name "Lantern Grove"
    // rather than the full publication name "Lantern Grove Literary Journal".
    expect(statusById.get('description-binding')).toBe('fail');
  });

  it('keeps committed public/fictional-nodes bundles strictly in sync with generator output', () => {
    for (const preset of FICTIONAL_NODE_PRESETS) {
      const generated = generatePublisherNode(preset.guidelines, preset.config);
      expect(generated.ok).toBe(true);
      if (!generated.ok) continue;

      const serialized = serializePublisherNode(generated.value);
      const nodeDir = path.join(REPO_ROOT, 'public', 'fictional-nodes', preset.config.slug);
      for (const [fileName, expectedContent] of Object.entries(serialized)) {
        const diskPath = path.join(nodeDir, fileName);
        expect(fs.existsSync(diskPath)).toBe(true);
        const actualContent = fs.readFileSync(diskPath, 'utf8');
        expect(actualContent).toBe(expectedContent);
      }

      const report = validatePublisherNodeBundle({
        manifest: readJson(path.join(nodeDir, 'agent-manifest.json')),
        network: readJson(path.join(nodeDir, generated.value.files.networkFile)),
        guidelines: readJson(path.join(nodeDir, 'guidelines.json')),
        links: readJson(path.join(nodeDir, 'links.json')),
      });
      expect(report.ok).toBe(true);
    }
  });

  it('detects drift when embedded instructions do not match guidelines.json', () => {
    const preset = findFictionalNodePreset('lantern-grove');
    expect(preset).toBeDefined();
    if (preset === undefined) return;
    const generated = generatePublisherNode(preset.guidelines, preset.config);
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;

    const tamperedGuidelines = {
      ...generated.value.guidelines,
      opportunity: {
        ...generated.value.guidelines.opportunity,
        fee: { kind: 'known' as const, amount: 99, currency: 'USD' },
      },
    };
    const report = validatePublisherNodeBundle({
      manifest: generated.value.manifest,
      network: generated.value.network,
      guidelines: tamperedGuidelines,
      links: generated.value.links,
    });
    expect(report.ok).toBe(false);
    expect(report.checks.find((check) => check.id === 'embedded-guidelines-match')?.status).toBe(
      'fail',
    );
  });

  it('detects serialized key-order drift in verifyNodeRegeneration', () => {
    const preset = findFictionalNodePreset('lantern-grove');
    expect(preset).toBeDefined();
    if (preset === undefined) return;
    const generated = generatePublisherNode(preset.guidelines, preset.config);
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;

    const { brand, networks, ...restManifest } = generated.value.manifest;
    const reorderedManifest = { ...restManifest, networks, brand };
    expect(deepJsonEqual(reorderedManifest, generated.value.manifest)).toBe(true);

    const check = verifyNodeRegeneration(
      { ...generated.value, manifest: reorderedManifest },
      preset.config,
    );
    expect(check.status).toBe('fail');
    expect(check.detail).toContain('Serialized drift detected in: agent-manifest.json');
  });

  it('detects drift when front_man mismatches between manifest and network', () => {
    const preset = findFictionalNodePreset('copper-harbor');
    expect(preset).toBeDefined();
    if (preset === undefined) return;
    const generated = generatePublisherNode(preset.guidelines, preset.config);
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;

    const tamperedManifest = {
      ...generated.value.manifest,
      networks: generated.value.manifest.networks.map((net) => ({
        ...net,
        front_man: 'different_agent',
      })),
      ...(generated.value.manifest.linking !== undefined
        ? {
            linking: {
              ...generated.value.manifest.linking,
              exports: generated.value.manifest.linking.exports.map((entry) => ({
                ...entry,
                front_man: 'different_agent',
              })),
            },
          }
        : {}),
    };
    const report = validatePublisherNodeBundle({
      manifest: tamperedManifest,
      network: generated.value.network,
      guidelines: generated.value.guidelines,
    });
    expect(report.ok).toBe(false);
    expect(report.checks.find((check) => check.id === 'network-schema')?.status).toBe('fail');
    expect(report.checks.find((check) => check.id === 'front-agent-match')?.status).toBe('fail');
  });

  it('rejects non-.invalid fictional submission URLs and real llm_router URLs', () => {
    const preset = findFictionalNodePreset('lantern-grove');
    expect(preset).toBeDefined();
    if (preset === undefined) return;
    const generated = generatePublisherNode(preset.guidelines, preset.config);
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;

    const badManifest = {
      ...generated.value.manifest,
      llm_router: { base_url: 'https://live-router.example.com/v1', mock: false },
    };
    const badGuidelines = {
      ...generated.value.guidelines,
      opportunity: {
        ...generated.value.guidelines.opportunity,
        officialSubmissionUrl: 'https://real-publisher.example.com/submit',
      },
    };
    const report = validatePublisherNodeBundle({
      manifest: badManifest,
      network: generated.value.network,
      guidelines: badGuidelines,
    });
    expect(report.ok).toBe(false);
    expect(report.checks.find((check) => check.id === 'fictional-safeguard')?.status).toBe('fail');
    expect(report.checks.find((check) => check.id === 'router-placeholder')?.status).toBe('fail');
  });

  it('rejects invalid config identifiers and missing embedded payloads', () => {
    const preset = findFictionalNodePreset('lantern-grove');
    expect(preset).toBeDefined();
    if (preset === undefined) return;

    const bad = generatePublisherNode(preset.guidelines, {
      slug: 'BAD SLUG!',
      networkName: 'Bad-Name',
      frontAgentName: '1bad',
      maxSteps: 99,
      denyOrigins: ['not-a-url'],
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.errors.length).toBeGreaterThanOrEqual(4);
    }

    const extracted = extractEmbeddedGuidelinesJson('No JSON line here.');
    expect(extracted.ok).toBe(false);
  });

  it('detects inconsistent companion links.json', () => {
    const preset = findFictionalNodePreset('briarwood');
    expect(preset).toBeDefined();
    if (preset === undefined) return;
    const generated = generatePublisherNode(preset.guidelines, preset.config);
    expect(generated.ok).toBe(true);
    if (!generated.ok) return;

    const report = validatePublisherNodeBundle({
      manifest: generated.value.manifest,
      network: generated.value.network,
      guidelines: generated.value.guidelines,
      links: {
        protocol: 'nsdeploy-link/v1',
        exports: [
          {
            network: 'wrong_network',
            front_man: 'wrong_agent',
            aliases: ['wrong_network'],
            url: 'wrong_network',
          },
        ],
      },
    });
    expect(report.ok).toBe(false);
    expect(report.checks.find((check) => check.id === 'links-consistency')?.status).toBe('fail');
  });

  it('evaluates deterministically across all three generated nodes (pass/unknown/fail)', () => {
    const asOf = '2026-12-21T00:00:00Z';

    const lantern = findFictionalNodePreset('lantern-grove');
    const copper = findFictionalNodePreset('copper-harbor');
    const briar = findFictionalNodePreset('briarwood');
    expect(lantern && copper && briar).toBeTruthy();
    if (!lantern || !copper || !briar) return;

    const lanternBundle = generatePublisherNode(lantern.guidelines, lantern.config);
    const copperBundle = generatePublisherNode(copper.guidelines, copper.config);
    const briarBundle = generatePublisherNode(briar.guidelines, briar.config);
    expect(lanternBundle.ok && copperBundle.ok && briarBundle.ok).toBe(true);
    if (!lanternBundle.ok || !copperBundle.ok || !briarBundle.ok) return;

    const lanternEval = evaluatePeerGuidelines(lanternBundle.value.guidelines, asOf);
    expect(lanternEval.ok).toBe(true);
    if (lanternEval.ok) {
      expect(lanternEval.value.decision).toBe('needs-manual-verification');
      expect(lanternEval.value.rules.some((rule) => rule.status === 'pass')).toBe(true);
    }

    const copperEval = evaluatePeerGuidelines(copperBundle.value.guidelines, asOf);
    expect(copperEval.ok).toBe(true);
    if (copperEval.ok) {
      expect(copperEval.value.rules.some((rule) => rule.status === 'unknown')).toBe(true);
      expect(copperEval.value.rules.find((rule) => rule.ruleId === 'genre')?.status).toBe('fail');
    }

    const briarEval = evaluateEligibility({
      opportunity: briarBundle.value.guidelines.opportunity,
      evidence: briarBundle.value.guidelines.evidence,
      asOf,
      maxEvidenceAgeDays: 90,
      author: {
        genre: 'speculative',
        language: 'en',
        wordCount: 3000,
        published: false,
        simultaneousSubmissionsAllowed: true,
        maximumFee: { amount: 10, currency: 'USD' },
        aiUse: 'used',
        rightsConstraints: ['exclusive-first-serial'],
      },
    });
    expect(briarEval.ok).toBe(true);
    if (briarEval.ok) {
      expect(briarEval.value.decision).toBe('ineligible');
      const statuses = new Map(briarEval.value.rules.map((r) => [r.ruleId, r.status]));
      expect(statuses.get('fee-budget')).toBe('fail');
      expect(statuses.get('simultaneous-submissions')).toBe('fail');
      expect(statuses.get('ai-policy')).toBe('fail');
      expect(statuses.get('rights-conflict')).toBe('fail');
      expect(statuses.get('genre')).toBe('pass');
    }
  });
});
