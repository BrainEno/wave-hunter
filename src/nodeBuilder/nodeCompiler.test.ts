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

describe('OAW Publisher Node Deploy Compiler', () => {
  it('compiles a real catalog publisher into a validated Profile 0.2 deployable bundle with SHA-256 checksums', async () => {
    const catalog = loadRealCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;
    const opp = catalog.value.opportunities[0];
    expect(opp).toBeDefined();
    if (opp === undefined) return;

    const compiled = compileOpportunityToOawNode(opp);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok) return;

    expect(compiled.allChecksPassed).toBe(true);
    expect(compiled.files.map((f) => f.fileName)).toContain('agent-manifest.json');
    expect(compiled.files.map((f) => f.fileName)).toContain('guidelines.json');
    expect(compiled.files.map((f) => f.fileName)).toContain('_headers');
    expect(compiled.files.map((f) => f.fileName)).toContain('DEPLOY.md');

    const checksums = await computeBundleChecksums(compiled.files);
    for (const file of compiled.files) {
      expect(checksums[file.fileName]).toMatch(/^[a-f0-9]{64}$/);
    }

    const pkg = JSON.parse(serializeDeployPackageJson(compiled, checksums)) as {
      schema: string;
      protocolProfile: string;
      files: Array<{ fileName: string; sha256: string }>;
    };
    expect(pkg.schema).toBe('wavehunter-oaw-node-deploy-bundle/v1');
    expect(pkg.protocolProfile).toBe('oaw-mvp-0.2');
    expect(pkg.files.length).toBe(compiled.files.length);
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
