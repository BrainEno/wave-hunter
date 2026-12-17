import { loadDemoCatalog } from '../src/data/demoCatalog.ts';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const r = loadDemoCatalog();
if (!r.ok) {
  console.error(JSON.stringify(r.errors));
  process.exit(1);
}
const out = 'public/catalog.json';
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(r.value, null, 2) + '\n');
console.log('wrote', out, 'with', r.value.opportunities.length, 'opportunities');
