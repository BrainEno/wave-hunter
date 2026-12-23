import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../data/realCatalog';
import {
  compileOpportunityToOawNode,
  computeBundleChecksums,
  generateCloudflareHeadersFile,
  serializeDeployPackageJson,
  slugifyPublisher,
  toNetworkName,
} from './nodeCompiler';

describe('OAW Synthetic Publisher Node Preview Compiler', () => {
  it('compiles a real catalog publisher into an honest synthetic preview fixture with SHA-256 checksums', async () => {
    const catalog = loadRealCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;
    const opp = catalog.value.opportunities[0];
    expect(opp).toBeDefined();
    if (opp === undefined) return;

    const compiled = compileOpportunityToOawNode(opp, { includeLinksFile: true });
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    expect(compiled.allChecksPassed).toBe(true);
    expect(compiled.includeLinksFile).toBe(true);
    expect(compiled.files.map((f) => f.fileName)).toContain('agent-manifest.json');
    expect(compiled.files.map((f) => f.fileName)).toContain('guidelines.json');
    expect(compiled.files.map((f) => f.fileName)).toContain('links.json');
    expect(compiled.files.map((f) => f.fileName)).toContain('_headers');
    expect(compiled.files.map((f) => f.fileName)).toContain('DEPLOY.md');

    // Honest synthetic preview fixture semantics preserved across all artifacts
    expect(compiled.bundle.guidelines.synthetic).toBe(true);
    expect(compiled.bundle.guidelines.publication.fictional).toBe(true);
    expect(compiled.bundle.guidelines.opportunity.officialSubmissionUrl).toMatch(/\.invalid\//);
    expect(compiled.bundle.manifest.peer_policy?.note).toContain(
      'Synthetic interoperability preview',
    );
    expect(compiled.bundle.manifest.peer_policy?.note).toContain(
      'editing the URL alone does NOT create an authorized official publisher node',
    );

    const deployMd = compiled.files.find((f) => f.fileName === 'DEPLOY.md')?.content ?? '';
    expect(deployMd).toContain('Synthetic Interoperability Preview Fixture');
    expect(deployMd).toContain('`links.json`');
    expect(deployMd).toContain('NOT** create an authorized official publisher node');

    const checksums = await computeBundleChecksums(compiled.files);
    for (const file of compiled.files) {
      expect(checksums[file.fileName]).toMatch(/^[a-f0-9]{64}$/);
    }

    const pkg = JSON.parse(serializeDeployPackageJson(compiled, checksums)) as {
      schema: string;
      protocolProfile: string;
      fixtureKind: string;
      synthetic: boolean;
      officialPublisherAuthorized: boolean;
      files: Array<{ fileName: string; sha256: string | null }>;
    };
    expect(pkg.schema).toBe('wavehunter-oaw-node-deploy-bundle/v1');
    expect(pkg.protocolProfile).toBe('oaw-mvp-0.2');
    expect(pkg.fixtureKind).toBe('synthetic-interoperability-preview');
    expect(pkg.synthetic).toBe(true);
    expect(pkg.officialPublisherAuthorized).toBe(false);
    expect(pkg.files.length).toBe(compiled.files.length);
  });

  it('omits links.json from both generated files AND DEPLOY.md when includeLinksFile is false', () => {
    const catalog = loadRealCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;
    const opp = catalog.value.opportunities[0];
    if (opp === undefined) return;

    const compiled = compileOpportunityToOawNode(opp, { includeLinksFile: false });
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    expect(compiled.includeLinksFile).toBe(false);
    expect(compiled.files.map((f) => f.fileName)).not.toContain('links.json');

    const deployMd = compiled.files.find((f) => f.fileName === 'DEPLOY.md')?.content ?? '';
    expect(deployMd).not.toContain('links.json');
    expect(deployMd).toContain('`agent-manifest.json`');
    expect(deployMd).toContain('`_headers`');
  });

  it('fails closed on serializeDeployPackageJson when allChecksPassed is false', () => {
    const catalog = loadRealCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;
    const opp = catalog.value.opportunities[0];
    if (opp === undefined) return;

    const compiled = compileOpportunityToOawNode(opp);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    const failedCompiled = { ...compiled, allChecksPassed: false };
    expect(() => serializeDeployPackageJson(failedCompiled, {})).toThrow(
      /validation checks failed/i,
    );
  });

  it('returns null checksums (never fake hash strings) when WebCrypto subtle is unavailable', async () => {
    const catalog = loadRealCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;
    const opp = catalog.value.opportunities[0];
    if (opp === undefined) return;

    const compiled = compileOpportunityToOawNode(opp);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    const originalCrypto = globalThis.crypto;
    Object.defineProperty(globalThis, 'crypto', {
      value: {},
      configurable: true,
    });
    try {
      const checksums = await computeBundleChecksums(compiled.files);
      for (const file of compiled.files) {
        expect(checksums[file.fileName]).toBeNull();
      }
    } finally {
      Object.defineProperty(globalThis, 'crypto', {
        value: originalCrypto,
        configurable: true,
      });
    }
  });

  it('fails closed on invalid custom network identifier and emits strict CORS + CSP _headers', () => {
    const catalog = loadRealCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;
    const opp = catalog.value.opportunities[0];
    if (opp === undefined) return;

    const invalid = compileOpportunityToOawNode(opp, { networkName: 'INVALID-UPPERCASE!' });
    expect(invalid.ok).toBe(false);

    const headers = generateCloudflareHeadersFile();
    expect(headers).toContain('Access-Control-Allow-Origin: *');
    expect(headers).toContain('X-Content-Type-Options: nosniff');
    expect(headers).toContain('Content-Type: application/json; charset=utf-8');

    expect(slugifyPublisher('The Kenyon Review!')).toBe('the-kenyon-review');
    expect(toNetworkName('123 Granta Magazine')).toBe('granta_magazine');
  });
});
