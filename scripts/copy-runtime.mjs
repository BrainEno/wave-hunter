import { cpSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Deploy the vendored nsDeploy browser runtime alongside the app bundle so the
// runtime worker and auditable upstream copies are available at /runtime/ on
// the published site. Upstream source: github.com/cognizant-ai-lab/nsdeploy
// (commit 11cd3acea436d67179cadc79c4b11d584d8959d1, Apache-2.0).
cpSync(resolve(root, 'runtime'), resolve(root, 'dist', 'runtime'), { recursive: true });
