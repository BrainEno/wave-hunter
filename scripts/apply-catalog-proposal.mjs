#!/usr/bin/env node
/**
 * WaveHunter Catalog Proposal Review CLI.
 *
 * Reads a locally exported `wavehunter-catalog-update-proposal/v1` JSON file,
 * validates it strictly against the current `src/data/realCatalog.ts` baseline
 * using the canonical TypeScript modules (`proposalDiff.ts` + `reverification.ts`),
 * and emits a deterministic Git unified diff for human review.
 *
 * SAFETY GUARANTEES:
 * - Read-only with respect to `src/data/realCatalog.ts` (NEVER modifies it).
 * - NEVER commits, pushes, merges, or accesses the network.
 * - Rejects `synthetic_demo` proposals, path traversal, forged snapshots,
 *   unconfirmed drafts, and manuscript content (fail closed, non-zero exit).
 *
 * Usage:
 *   pnpm catalog:proposal -- --input proposal.json
 *   pnpm catalog:proposal -- --input proposal.json --output proposal.patch
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

function parseArgs(argv) {
  let inputPath = null;
  let outputPath = null;
  let help = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') continue;
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--input' || arg === '-i') {
      inputPath = argv[i + 1] ?? null;
      i += 1;
    } else if (arg.startsWith('--input=')) {
      inputPath = arg.slice('--input='.length);
    } else if (arg === '--output' || arg === '-o') {
      outputPath = argv[i + 1] ?? null;
      i += 1;
    } else if (arg.startsWith('--output=')) {
      outputPath = arg.slice('--output='.length);
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  return { inputPath, outputPath, help };
}

function printUsage() {
  console.log(
    [
      'WaveHunter Catalog Proposal Review CLI (Read-Only Diff Generator)',
      '',
      'Usage:',
      '  pnpm catalog:proposal -- --input <proposal.json> [--output <proposal.patch>]',
      '',
      'Options:',
      '  --input, -i   Path to a local wavehunter-catalog-update-proposal/v1 JSON file (required)',
      '  --output, -o  Optional path to write the generated unified .patch file',
      '  --help, -h    Show this help text',
      '',
      'Note: This tool NEVER modifies src/data/realCatalog.ts, never runs git commands,',
      'and never sends any data over the network.',
    ].join('\n'),
  );
}

async function loadEngine() {
  const require = createRequire(import.meta.url);
  const viteEntry = require.resolve('vite', { paths: [repoRoot] });
  const viteRequire = createRequire(viteEntry);
  const { build } = viteRequire('esbuild');

  const bundle = await build({
    stdin: {
      contents: `
        export {
          DEFAULT_REAL_CATALOG_REL_PATH,
          generateCatalogProposalDiff,
          validateSafeCliPath,
        } from './src/audit/proposalDiff.ts';
      `,
      resolveDir: repoRoot,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    packages: 'external',
  });

  const code = bundle.outputFiles[0].text;
  const localRequire = createRequire(path.join(repoRoot, 'package.json'));
  const mod = { exports: {} };
  const evaluate = new Function('require', 'exports', 'module', code);
  evaluate(localRequire, mod.exports, mod);
  return mod.exports;
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  }

  if (parsed.help) {
    printUsage();
    process.exit(0);
  }

  if (parsed.inputPath === null || parsed.inputPath.trim() === '') {
    console.error('Error: Missing required --input <proposal.json> argument.');
    printUsage();
    process.exit(1);
  }

  const engine = await loadEngine();
  const cwd = process.cwd();

  const safeInput = engine.validateSafeCliPath(parsed.inputPath, {
    repoRoot: cwd,
    mode: 'input',
  });
  if (!safeInput.ok) {
    console.error(`Validation failed (input path): ${safeInput.error}`);
    process.exit(1);
  }

  let safeOutput = null;
  if (parsed.outputPath !== null) {
    const outCheck = engine.validateSafeCliPath(parsed.outputPath, {
      repoRoot: cwd,
      mode: 'output',
    });
    if (!outCheck.ok) {
      console.error(`Validation failed (output path): ${outCheck.error}`);
      process.exit(1);
    }
    safeOutput = outCheck.resolvedPath;
  }

  if (!fs.existsSync(safeInput.resolvedPath)) {
    console.error(`Error: Input proposal file not found: ${safeInput.resolvedPath}`);
    process.exit(1);
  }

  const rawProposalJson = fs.readFileSync(safeInput.resolvedPath, 'utf8');
  const realCatalogAbsPath = path.join(repoRoot, engine.DEFAULT_REAL_CATALOG_REL_PATH);
  const realCatalogSource = fs.readFileSync(realCatalogAbsPath, 'utf8');

  const result = engine.generateCatalogProposalDiff({
    rawProposalJson,
    realCatalogSource,
  });

  if (!result.ok) {
    console.error('Proposal Validation: FAILED');
    for (const err of result.errors) {
      console.error(`  - ${err.path}: ${err.message}`);
    }
    process.exit(1);
  }

  const { summary, unifiedDiff } = result;
  console.log(`Proposal ID: ${summary.proposalId}`);
  console.log(`Catalog Kind: ${summary.catalogKind}`);
  console.log(
    `Opportunities Affected: ${summary.opportunityCount} (${summary.opportunityIds.join(', ')})`,
  );
  console.log(`Claim Fields: ${summary.claimFields.join(', ')}`);
  console.log(
    `Actions: add=${summary.actionCounts.add}, replace=${summary.actionCounts.replace}, revoke=${summary.actionCounts.revoke}`,
  );
  console.log(`Validation Result: ${summary.validationStatus}`);
  console.log('Static Catalog Modified: false (read-only review diff)');

  if (safeOutput !== null) {
    fs.mkdirSync(path.dirname(safeOutput), { recursive: true });
    fs.writeFileSync(safeOutput, unifiedDiff, 'utf8');
    console.log(`Patch Written: ${safeOutput}`);
  } else {
    console.log('');
    process.stdout.write(unifiedDiff);
  }
}

main().catch((err) => {
  console.error(`Fatal error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
