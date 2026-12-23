/**
 * Open Agentic Web (OAW) MVP Profile 0.2 Synthetic Publisher Node Preview Compiler.
 *
 * Converts any WaveHunter Opportunity (built-in real, custom, live, or demo)
 * into a schema-validated, read-only **synthetic interoperability preview
 * fixture** conforming to OAW MVP Profile 0.2:
 *   - `agent-manifest.json`
 *   - `<networkName>.network.json`
 *   - `guidelines.json` (stamped `synthetic: true`, `fictional: true`, `.invalid` URL)
 *   - `links.json` (optional; omitted from DEPLOY.md when disabled)
 *   - `_headers` (Cloudflare Pages CORS + CSP + nosniff + JSON Content-Type)
 *   - `DEPLOY.md` (bilingual EN / Simplified Chinese preview deployment guide)
 *
 * Anti-spoofing invariant:
 *   This compiler NEVER claims official publisher authorization. Editing the
 *   origin URL alone does NOT create an authorized official publisher node.
 *
 * Fail-closed invariant:
 *   Export serialization refuses bundles with failed validation or regeneration
 *   checks, and unavailable WebCrypto digests are returned as `null` (never
 *   formatted as fake `sha256:` hashes).
 */

import type { Opportunity } from '../domain/opportunity';
import type { PeerGuidelinesPayload } from '../agent/peerResult';
import {
  generatePublisherNode,
  serializePublisherNode,
  validatePublisherNodeBundle,
  verifyNodeRegeneration,
} from '../publisherNode/generator';
import type { BundleCheckItem, PublisherNodeBundle } from '../publisherNode/types';

export interface CompiledDeployFile {
  readonly fileName: string;
  readonly mimeType: string;
  readonly content: string;
  readonly bytes: number;
}

export interface CompiledOawNodeResult {
  readonly ok: true;
  readonly slug: string;
  readonly networkName: string;
  readonly frontAgentName: string;
  readonly includeLinksFile: boolean;
  readonly bundle: PublisherNodeBundle;
  readonly checks: readonly BundleCheckItem[];
  readonly allChecksPassed: boolean;
  readonly files: readonly CompiledDeployFile[];
}

export interface CompiledOawNodeFailure {
  readonly ok: false;
  readonly errors: readonly string[];
}

export type CompileOawNodeOutcome = CompiledOawNodeResult | CompiledOawNodeFailure;

/** Convert any publisher name or ID into a valid lowercase kebab-case slug (2-48 chars). */
export function slugifyPublisher(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned.length >= 2 ? cleaned : 'publisher-node';
}

/** Convert any publisher name or slug into a valid lowercase snake_case OAW network identifier. */
export function toNetworkName(input: string): string {
  const base = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/^[^a-z]+/, '')
    .slice(0, 48);
  return base.length >= 2 ? base : 'literary_publisher';
}

/**
 * Build a schema-valid WaveHunter v1 PeerGuidelinesPayload from any Opportunity.
 * Preserves RFC 2606 `.invalid` URL isolation plus `synthetic: true` and
 * `fictional: true` so compiled preview artifacts never impersonate official
 * publisher endpoints.
 */
export function opportunityToPeerGuidelinesPayload(
  opportunity: Opportunity,
  slug?: string,
): PeerGuidelinesPayload {
  const safeSlug =
    slug !== undefined && slug.trim() !== ''
      ? slug.trim()
      : slugifyPublisher(opportunity.publisher);
  const isolatedUrl = `https://${safeSlug}.invalid/submit`;
  const isolatedOpportunity: Opportunity = {
    ...opportunity,
    officialSubmissionUrl: isolatedUrl,
    evidence: opportunity.evidence.map((entry) => ({
      ...entry,
      sourceUrl: isolatedUrl,
    })),
  };

  const evidenceEntries = isolatedOpportunity.evidence.map((entry) => ({
    field: entry.claimFields[0] ?? 'general',
    sourceUrl: entry.sourceUrl,
    excerpt: entry.excerpt ?? '',
    verifiedAt: entry.retrievedAt,
  }));

  return {
    schemaVersion: 1,
    synthetic: true,
    publication: {
      name: opportunity.publisher,
      fictional: true,
    },
    opportunity: isolatedOpportunity,
    evidence: evidenceEntries,
  };
}

/** Generate strict Cloudflare Pages `_headers` ensuring OAW Profile 0.2 CORS & security. */
export function generateCloudflareHeadersFile(): string {
  return [
    '# Open Agentic Web (OAW) MVP Profile 0.2 — Synthetic Preview Fixture Headers',
    '# Compatible with Cloudflare Pages & Netlify zero-backend static hosting.',
    '',
    '/*',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: no-referrer',
    "  Content-Security-Policy: default-src 'none'; frame-ancestors 'none'",
    '',
    '/*.json',
    '  Access-Control-Allow-Origin: *',
    '  Access-Control-Allow-Methods: GET, HEAD, OPTIONS',
    '  Content-Type: application/json; charset=utf-8',
    '  Cache-Control: public, max-age=300',
    '',
  ].join('\n');
}

function formatCodeFileListEn(fileNames: readonly string[]): string {
  const wrapped = fileNames.map((name) => `\`${name}\``);
  if (wrapped.length <= 1) return wrapped[0] ?? '';
  if (wrapped.length === 2) return `${wrapped[0]} and ${wrapped[1]}`;
  return `${wrapped.slice(0, -1).join(', ')}, and ${wrapped[wrapped.length - 1]}`;
}

function formatCodeFileListZh(fileNames: readonly string[]): string {
  const wrapped = fileNames.map((name) => `\`${name}\``);
  if (wrapped.length <= 1) return wrapped[0] ?? '';
  return `${wrapped.slice(0, -1).join('、')} 与 ${wrapped[wrapped.length - 1]}`;
}

/**
 * Generate a bilingual EN / Simplified Chinese preview deployment guide whose
 * file list matches the exact generated files (omitting `links.json` when
 * `includeLinksFile` is false) and explicitly discloses synthetic preview
 * semantics.
 */
export function generateDeployGuideMarkdown(params: {
  readonly publisher: string;
  readonly slug: string;
  readonly networkName: string;
  readonly originHint: string;
  readonly generatedFileNames: readonly string[];
}): string {
  const { publisher, slug, networkName, originHint, generatedFileNames } = params;
  const deployFilesEn = formatCodeFileListEn(generatedFileNames);
  const deployFilesZh = formatCodeFileListZh(generatedFileNames);

  return [
    `# ${publisher} — OAW Profile 0.2 Synthetic Interoperability Preview Fixture`,
    '',
    `> Compiled by WaveHunter OAW Synthetic Preview Studio (\`${slug}\` / \`${networkName}\`).`,
    '> **Synthetic Preview Fixture Notice:** This bundle is intentionally stamped `synthetic: true`, `fictional: true`, and uses an RFC 2606 `.invalid` URL so it cannot impersonate an official publisher.',
    '> **Important:** Editing the origin URL or hosting domain alone does **NOT** create an authorized official publisher node. Official publisher nodes must be authored, verified, and self-hosted by the publication on its canonical domain.',
    '',
    '## Included Files in This Bundle',
    '',
    ...generatedFileNames.map((name) => `- \`${name}\``),
    '',
    '## English — 3-Step Preview Deployment (Cloudflare Pages)',
    '',
    `1. Place ${deployFilesEn} in a static folder (e.g. \`public/\`).`,
    `2. Deploy the preview fixture to Cloudflare Pages (\`npx wrangler pages deploy public --project-name ${slug}\`) or any HTTPS static host.`,
    `3. Paste your preview HTTPS origin (e.g. \`${originHint}\`) into WaveHunter **Discovery → Live OAW Nodes** to test OAW Profile 0.2 interoperability and SHA-256 verification. WaveHunter will continue flagging this fixture as synthetic.`,
    '',
    '## 简体中文 — 三步合成预览节点部署指南（Cloudflare Pages）',
    '',
    '> **合成互操作预览说明：** 本部署包默认带有 `synthetic: true`、`fictional: true` 与 RFC 2606 `.invalid` 隔离链接，仅用于 OAW Profile 0.2 协议互操作测试，不代表任何官方刊物背书。仅修改目标 URL 或托管域名**不会**使其成为官方授权出版物节点。',
    '',
    `1. 将 ${deployFilesZh} 放入同一静态目录（如 \`public/\`）。`,
    `2. 执行 \`npx wrangler pages deploy public --project-name ${slug}\` 或上传至任意支持 HTTPS + CORS 的静态托管平台。`,
    `3. 将预览 HTTPS 域名（如 \`${originHint}\`）粘贴到 WaveHunter 的 **发现机会 → 实时 OAW 节点**，即可测试 OAW Profile 0.2 协议互操作性与 SHA-256 校验（系统将继续将其标识为合成预览节点）。`,
    '',
  ].join('\n');
}

/**
 * Deterministically compile any Opportunity into a validated OAW MVP Profile 0.2
 * synthetic interoperability preview bundle.
 */
export function compileOpportunityToOawNode(
  opportunity: Opportunity,
  options?: {
    readonly slug?: string;
    readonly networkName?: string;
    readonly frontAgentName?: string;
    readonly includeLinksFile?: boolean;
    readonly originHint?: string;
  },
): CompileOawNodeOutcome {
  const slug = options?.slug?.trim() || slugifyPublisher(opportunity.publisher);
  const networkName = options?.networkName?.trim() || toNetworkName(opportunity.publisher);
  const frontAgentName = options?.frontAgentName?.trim() || `${networkName}_agent`;
  const includeLinksFile = options?.includeLinksFile ?? true;
  const originHint = options?.originHint?.trim() || `https://${slug}.pages.dev`;

  const guidelinesPayload = opportunityToPeerGuidelinesPayload(opportunity, slug);
  const config = {
    slug,
    networkName,
    frontAgentName,
    includeLinksFile,
    tags: ['oaw-profile-0.2', 'synthetic-preview-fixture', 'read-only'] as const,
    policyNote: `Synthetic interoperability preview fixture (synthetic: true, fictional: true, .invalid URL) modeled on ${opportunity.publisher}. Read-only OAW Profile 0.2 test artifact; editing the URL alone does NOT create an authorized official publisher node.`,
  };

  const generated = generatePublisherNode(guidelinesPayload, config);
  if (!generated.ok) {
    return {
      ok: false,
      errors: generated.errors.map((err) => `${err.path}: ${err.message}`),
    };
  }

  const validation = validatePublisherNodeBundle({
    manifest: generated.value.manifest,
    network: generated.value.network,
    guidelines: generated.value.guidelines,
    links: generated.value.links,
  });
  const regeneration = verifyNodeRegeneration(generated.value, config);
  const checks: readonly BundleCheckItem[] = [...validation.checks, regeneration];
  const allChecksPassed = checks.every((c) => c.status === 'pass');
  const serialized = serializePublisherNode(generated.value);

  const headersContent = generateCloudflareHeadersFile();
  const deployFileNames = [...Object.keys(serialized), '_headers'];
  const deployMdContent = generateDeployGuideMarkdown({
    publisher: opportunity.publisher,
    slug,
    networkName,
    originHint,
    generatedFileNames: deployFileNames,
  });

  const encoder = new TextEncoder();
  const makeFile = (fileName: string, mimeType: string, content: string): CompiledDeployFile => ({
    fileName,
    mimeType,
    content,
    bytes: encoder.encode(content).byteLength,
  });

  const files: CompiledDeployFile[] = Object.entries(serialized).map(([fileName, content]) =>
    makeFile(fileName, 'application/json', content),
  );
  files.push(makeFile('_headers', 'text/plain', headersContent));
  files.push(makeFile('DEPLOY.md', 'text/markdown', deployMdContent));

  return {
    ok: true,
    slug,
    networkName,
    frontAgentName,
    includeLinksFile,
    bundle: generated.value,
    checks,
    allChecksPassed,
    files,
  };
}

/**
 * Compute hex SHA-256 digest for each compiled file using WebCrypto.
 * Returns `null` for each file when `crypto.subtle` is unavailable (never
 * fabricates a placeholder string that could be misread as a valid hash).
 */
export async function computeBundleChecksums(
  files: readonly CompiledDeployFile[],
): Promise<Readonly<Record<string, string | null>>> {
  const result: Record<string, string | null> = {};
  const subtle = typeof globalThis.crypto !== 'undefined' ? globalThis.crypto.subtle : undefined;
  if (subtle === undefined) {
    for (const file of files) {
      result[file.fileName] = null;
    }
    return result;
  }
  const encoder = new TextEncoder();
  await Promise.all(
    files.map(async (file) => {
      const digest = await subtle.digest('SHA-256', encoder.encode(file.content));
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      result[file.fileName] = hex;
    }),
  );
  return result;
}

/**
 * Serialize the compiled preview bundle into one portable JSON package.
 * Fail-closed: throws if any Profile 0.2 validation or regeneration check failed.
 */
export function serializeDeployPackageJson(
  compiled: CompiledOawNodeResult,
  checksums: Readonly<Record<string, string | null>>,
): string {
  if (!compiled.allChecksPassed) {
    throw new Error(
      'Cannot export deploy bundle: one or more OAW Profile 0.2 validation checks failed.',
    );
  }
  return JSON.stringify(
    {
      schema: 'wavehunter-oaw-node-deploy-bundle/v1',
      protocolProfile: 'oaw-mvp-0.2',
      fixtureKind: 'synthetic-interoperability-preview',
      synthetic: true,
      officialPublisherAuthorized: false,
      slug: compiled.slug,
      networkName: compiled.networkName,
      frontAgentName: compiled.frontAgentName,
      includeLinksFile: compiled.includeLinksFile,
      allChecksPassed: compiled.allChecksPassed,
      files: compiled.files.map((file) => ({
        fileName: file.fileName,
        mimeType: file.mimeType,
        bytes: file.bytes,
        sha256: checksums[file.fileName] ?? null,
        content: file.content,
      })),
    },
    null,
    2,
  );
}
