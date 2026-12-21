/**
 * Regenerate all committed fictional publisher-node static bundles under
 * `public/fictional-nodes/<slug>/` from `src/publisherNode/fixtures.ts`.
 *
 * Uses the exact same TypeScript generator module (`generator.ts`) via Vite's
 * bundled esbuild so there is zero drift between CLI output, browser UI output,
 * and unit-test output.
 */

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const viteEntry = require.resolve('vite');
const viteRequire = createRequire(viteEntry);
const { build } = viteRequire('esbuild');

const checkOnly = process.argv.includes('--check');
const repoRoot = process.cwd();

const bundle = await build({
  stdin: {
    contents: `
      import fs from 'node:fs';
      import path from 'node:path';
      import { FICTIONAL_NODE_PRESETS } from './src/publisherNode/fixtures.ts';
      import {
        generatePublisherNode,
        serializePublisherNode,
        validatePublisherNodeBundle,
      } from './src/publisherNode/generator.ts';

      export function run(repoRoot, checkOnly) {
        const outRoot = path.join(repoRoot, 'public', 'fictional-nodes');
        let driftCount = 0;
        for (const preset of FICTIONAL_NODE_PRESETS) {
          const generated = generatePublisherNode(preset.guidelines, preset.config);
          if (!generated.ok) {
            throw new Error(
              'Failed to generate node ' + preset.config.slug + ': ' + JSON.stringify(generated.errors),
            );
          }
          const validation = validatePublisherNodeBundle({
            manifest: generated.value.manifest,
            network: generated.value.network,
            guidelines: generated.value.guidelines,
            links: generated.value.links,
          });
          if (!validation.ok) {
            throw new Error(
              'Generated node ' + preset.config.slug + ' failed validation: ' + JSON.stringify(validation.errors),
            );
          }
          const files = serializePublisherNode(generated.value);
          const dir = path.join(outRoot, preset.config.slug);
          if (!checkOnly) {
            fs.mkdirSync(dir, { recursive: true });
          }
          for (const [name, content] of Object.entries(files)) {
            const target = path.join(dir, name);
            if (checkOnly) {
              const existing = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : null;
              if (existing !== content) {
                console.error('DRIFT:', path.relative(repoRoot, target));
                driftCount += 1;
              }
            } else {
              fs.writeFileSync(target, content, 'utf8');
            }
          }
          if (!checkOnly) {
            console.log('Generated', preset.config.slug + ':', Object.keys(files).join(', '));
          }
        }
        return driftCount;
      }
    `,
    resolveDir: repoRoot,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
});

const source = bundle.outputFiles[0].text;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;
const mod = await import(moduleUrl);
const driftCount = mod.run(repoRoot, checkOnly);
if (checkOnly && driftCount > 0) {
  console.error(`Found ${driftCount} out-of-sync publisher-node artifact(s).`);
  process.exit(1);
}
if (checkOnly) {
  console.log('All fictional publisher-node artifacts are in sync.');
}
