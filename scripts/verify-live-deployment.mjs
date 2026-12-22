import assert from 'node:assert/strict';

const expectedSha = process.env.EXPECTED_SHA;
const expectedBranch = process.env.EXPECTED_BRANCH;
const productionBranch = process.env.PRODUCTION_BRANCH;

assert.match(expectedSha ?? '', /^[0-9a-f]{40}$/i);
assert.ok(expectedBranch, 'EXPECTED_BRANCH must be provided');
assert.ok(productionBranch, 'PRODUCTION_BRANCH must be provided');

const branchSlug =
  expectedBranch === productionBranch
    ? ''
    : expectedBranch
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        // Cloudflare Pages currently truncates branch preview aliases to 28 chars.
        .slice(0, 28);

assert.ok(branchSlug.length <= 28, 'Cloudflare Pages preview alias must fit its branch label.');

const originFor = (projectName) =>
  `https://${branchSlug ? `${branchSlug}.` : ''}${projectName}.pages.dev`;

const appOrigin = originFor('wavehunter-preview');
const services = [
  {
    name: 'Lantern Grove',
    origin: originFor('wh-lantern-grove-preview'),
    networkFile: 'fictional_publisher.network.json',
  },
  {
    name: 'Briarwood',
    origin: originFor('wh-briarwood-preview'),
    networkFile: 'briarwood_speculative.network.json',
  },
  {
    name: 'Copper Harbor',
    origin: originFor('wh-copper-harbor-preview'),
    networkFile: 'copper_harbor_poetry.network.json',
  },
];
const origins = [
  { name: 'WaveHunter app', origin: appOrigin },
  ...services.map(({ name, origin }) => ({ name, origin })),
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function request(url) {
  return fetch(url, {
    method: 'GET',
    redirect: 'manual',
    headers: { Origin: appOrigin },
    signal: AbortSignal.timeout(15_000),
  });
}

async function fetchJson(url, requireCors = false) {
  const response = await request(url);
  assert.equal(response.status, 200, `${url} returned HTTP ${response.status}`);
  assert.equal(response.redirected, false, `${url} unexpectedly redirected`);
  assert.ok(
    response.headers.get('content-type')?.includes('application/json'),
    `${url} did not return JSON content-type`,
  );
  if (requireCors) {
    assert.equal(
      response.headers.get('access-control-allow-origin'),
      '*',
      `${url} is missing the expected CORS header`,
    );
  }
  return response.json();
}

async function waitForExactCommit() {
  const deadline = Date.now() + 10 * 60 * 1000;
  let lastState = 'No deployment metadata received yet.';

  while (Date.now() < deadline) {
    const states = await Promise.all(
      origins.map(async ({ name, origin }) => {
        try {
          const metadata = await fetchJson(`${origin}/deployment.json`);
          return {
            name,
            matches: metadata.commit === expectedSha && metadata.branch === expectedBranch,
          };
        } catch (error) {
          return {
            name,
            matches: false,
            error: error instanceof Error ? error.message : String(error),
          };
        }
      }),
    );

    if (states.every((state) => state.matches)) return;
    lastState = JSON.stringify(states);
    console.log(`Waiting for commit ${expectedSha.slice(0, 12)} on all origins: ${lastState}`);
    await sleep(10_000);
  }

  throw new Error(`Timed out waiting for commit ${expectedSha}. Last state: ${lastState}`);
}

async function verifyApp() {
  const page = await request(appOrigin);
  assert.equal(page.status, 200, 'WaveHunter app did not return HTTP 200');
  assert.ok(
    page.headers.get('content-type')?.includes('text/html'),
    'WaveHunter app did not return HTML',
  );
  assert.match(await page.text(), /WaveHunter/i);

  const manifest = await fetchJson(`${appOrigin}/agent-manifest.json`);
  const actions = manifest.actions?.agentTools ?? [];
  const expectedActions = [
    'search_opportunities',
    'get_opportunity',
    'check_eligibility',
    'plan_submission_schedule',
  ];
  for (const action of expectedActions) {
    assert.ok(actions.includes(action), `Missing runtime action: ${action}`);
  }

  const network = await fetchJson(`${appOrigin}/wave_hunter.network.json`);
  assert.ok(Array.isArray(network.tools), 'WaveHunter network has no tools array');
  console.log('PASS: app HTML, manifest, actions, and network JSON');
}

async function verifyPublisher(service) {
  const manifest = await fetchJson(`${service.origin}/agent-manifest.json`, true);
  assert.equal(manifest.networks?.length, 1);
  assert.equal(manifest.networks[0].hocon, `./${service.networkFile}`);

  const network = await fetchJson(`${service.origin}/${service.networkFile}`, true);
  assert.ok(Array.isArray(network.tools));

  const guidelines = await fetchJson(`${service.origin}/guidelines.json`, true);
  assert.equal(guidelines.synthetic, true);
  assert.equal(guidelines.publication?.fictional, true);
  console.log(`PASS: ${service.name} JSON, manifest, and CORS`);
}

await waitForExactCommit();
await verifyApp();
for (const service of services) {
  await verifyPublisher(service);
}

console.log(`PASS: all four HTTPS origins serve ${expectedSha} on ${expectedBranch}`);
