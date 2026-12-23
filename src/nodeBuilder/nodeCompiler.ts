/**
 * Open Agentic Web (OAW) MVP Profile 0.2 Publisher Node Deploy Compiler.
 *
 * Converts ANY WaveHunter Opportunity (from the 25 real publishers, custom
 * user-added magazines, or live nodes) into a schema-validated, deploy-ready
 * static OAW Profile 0.2 Publisher Node bundle:
 *   - `agent-manifest.json`
 *   - `<networkName>.network.json`
 *   - `guidelines.json`
 *   - `links.json` (optional)
 *   - `_headers` (Cloudflare Pages CORS + CSP + nosniff + JSON Content-Type)
 *   - `DEPLOY.md` (bilingual EN / Simplified Chinese zero-backend deployment guide)
 *
 * Runs 100% locally in the browser with live WebCrypto SHA-256 checksums.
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
 * Uses RFC 2606 `.invalid` isolation domain for preview artifacts so community-
 * compiled bundles never spoof an official publisher endpoint unless self-hosted.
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
    '# Open Agentic Web (OAW) MVP Profile 0.2 — Static Publisher Node Headers',
    '# Compatible with Cloudflare Pages & Netlify zero-backend hosting.',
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

/** Generate a concise bilingual EN / Simplified Chinese deployment guide. */
export function generateDeployGuideMarkdown(params: {
  readonly publisher: string;
  readonly slug: string;
  readonly networkName: string;
  readonly originHint: string;
}): string {
  const { publisher, slug, networkName, originHint } = params;
  return [
    `# ${publisher} — Open Agentic Web (OAW) Profile 0.2 Publisher Node`,
    '',
    `> Compiled by WaveHunter OAW Publisher Node Studio (\`${slug}\` / \`${networkName}\`).`,
    '',
    '## English — 3-Step Zero-Backend Deploy (Cloudflare Pages)',
    '',
    `1. Place \`agent-manifest.json\`, \`${networkName}.network.json\`, \`guidelines.json\`, \`links.json\`, and \`_headers\` in a static folder (e.g. \`public/\`).`,
    `2. Deploy the folder to Cloudflare Pages (\`npx wrangler pages deploy public --project-name ${slug}\`) or any HTTPS static host.`,
    `3. Paste your live HTTPS origin (e.g. \`${originHint}\`) into WaveHunter **Discovery → Live OAW Nodes** to verify SHA-256 provenance live.`,
    '',
    '## 简体中文 — 三步零后端部署指南（Cloudflare Pages）',
    '',
    `1. 将 \`agent-manifest.json\`、\`${networkName}.network.json\`、\`guidelines.json\`、\`links.json\` 与 \`_headers\` 放入同一静态目录（如 \`public/\`）。`,
    `2. 执行 \`npx wrangler pages deploy public --project-name ${slug}\` 或上传至任意支持 HTTPS + CORS 的静态托管平台。`,
    `3. 将线上 HTTPS 域名（如 \`${originHint}\`）粘贴到 WaveHunter 的 **发现机会 → 实时 OAW 节点**，即可实时验证 SHA-256 存证与资格规则。`,
    '',
  ].join('\n');
}

/**
 * Deterministically compile any Opportunity into a validated, deploy-ready
 * OAW MVP Profile 0.2 static publisher node bundle.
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
    tags: ['oaw-profile-0.2', 'literary-publisher', 'read-only'] as const,
    policyNote: `Read-only OAW Profile 0.2 guidelines node compiled for ${opportunity.publisher}.`,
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
  const deployMdContent = generateDeployGuideMarkdown({
    publisher: opportunity.publisher,
    slug,
    networkName,
    originHint,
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
    bundle: generated.value,
    checks,
    allChecksPassed,
    files,
  };
}

/** Compute hex SHA-256 digest for each compiled file using WebCrypto. */
export async function computeBundleChecksums(
  files: readonly CompiledDeployFile[],
): Promise<Readonly<Record<string, string>>> {
  const result: Record<string, string> = {};
  const subtle = typeof globalThis.crypto !== 'undefined' ? globalThis.crypto.subtle : undefined;
  if (subtle === undefined) {
    for (const file of files) {
      result[file.fileName] = 'unavailable-in-non-secure-context';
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

/** Serialize the entire deployable node bundle into one portable JSON package. */
export function serializeDeployPackageJson(
  compiled: CompiledOawNodeResult,
  checksums: Readonly<Record<string, string>>,
): string {
  return JSON.stringify(
    {
      schema: 'wavehunter-oaw-node-deploy-bundle/v1',
      protocolProfile: 'oaw-mvp-0.2',
      slug: compiled.slug,
      networkName: compiled.networkName,
      frontAgentName: compiled.frontAgentName,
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
