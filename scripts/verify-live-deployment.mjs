import assert from 'node:assert/strict';

const expectedSha = process.env.EXPECTED_SHA;
const expectedBranch = process.env.EXPECTED_BRANCH;

assert.match(expectedSha ?? '', /^[0-9a-f]{40}$/i, 'EXPECTED_SHA must be a full Git commit SHA');
assert.equal(expectedBranch, 'agent/gemini/17-open-agentic-web-interop');

const appOrigin = 'https://wavehunter-preview.pages.dev';
const services = [
  {
    name: 'Lantern Grove',
    origin: 'https://wh-lantern-grove-preview.pages.dev',
    networkFile: 'fictional_publisher.network.json',
  },
  {
    name: 'Briarwood',
    origin: 'https://wh-briarwood-preview.pages.dev',
    networkFile: 'briarwood_speculative.network.json',
  },
  {
    name: 'Copper Harbor',
    origin: 'https://wh-copper-harbor-preview.pages.dev',
    networkFile: 'copper_harbor_poetry.network.json',
  },
];

const origins = [
  { name: 'WaveHunter app', origin: appOrigin },
  ...services.map(({ name, origin }) => ({ name, origin })),
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(url, origin) {
  return fetch(url, {
    method: 'GET',
    redirect: 'manual',
    headers: { Origin: origin ?? appOrigin },
    signal: AbortSignal.timeout(15_000),
  });
}

async function fetchJson(url, { requireCors = false } = {}) {
  const response = await get(url, appOrigin);
  assert.equal(response.status, 200, `${url} returned HTTP ${response.status}`);
  assert.equal(response.redirected, false, `${url} unexpectedly redirected`);
  assert.match(
    response.headers.get('content-type') ?? '',
    /application\\/json/i,
    `${url} did not return JSON content-type`,
  );
  if (requireCors) {
    assert.equal(
      response.headers.get('access-control-allow-origin'),
      '*',
      `${url} is missing permissive CORS for the public fixture`,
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
            commit: metadata.commit,
            branch: metadata.branch,
            matches: metadata.commit === expectedSha && metadata.branch === expectedBranch,
          };
        } catch (error) {
          return { name, matches: false, error: error instanceof Error ? error.message : String(error) };
        }
      }),
    );

    if (states.every((state) => state.matches)) return;
    lastState = JSON.stringify(states);
    console.log(`Waiting for all four public origins to deploy ${expectedSha.slice(0, 12)}: ${lastState}`);
    await sleep(10_000);
  }

  throw new Error(
    `Timed out waiting for all Cloudflare Pages origins to publish ${expectedSha}. Last state: ${lastState}`,
  );
}

async function verifyApp() {
  const page = await get(appOrigin);
  assert.equal(page.status, 200, 'WaveHunter app did not return HTTP 200');
  assert.match(page.headers.get('content-type') ?? '', /text\\/html/i);
  const html = await page.text();
  assert.match(html, /WaveHunter/i, 'The deployed HTML does not identify WaveHunter');

  const manifest = await fetchJson(`${appOrigin}/agent-manifest.json`);
  const actions = manifest.actions?.agentTools ?? [];
  for (const action of [
    'search_opportunities',
    'get_opportunity',
    'check_eligibility',
    'plan_submission_schedule',
  ]) {
    assert.ok(actions.includes(action), `The deployed manifest is missing ${action}`);
  }

  const network = await fetchJson(`${appOrigin}/wave_hunter.network.json`);
  assert.ok(Array.isArray(network.tools), 'The deployed WaveHunter network has no tools array');
  console.log('PASS: app HTML, manifest, four declared actions, and network JSON');
}

async function verifyPublisher(service) {
  const manifest = await fetchJson(`${service.origin}/agent-manifest.json`, { requireCors: true });
  assert.equal(manifest.networks?.length, 1, `${service.name} manifest must expose one network`);
  const network = await fetchJson(`${service.origin}/${service.networkFile}`, { requireCors: true });
  assert.ok(Array.isArray(network.tools), `${service.name} network has no tools array`);

  const guidelines = await fetchJson(`${service.origin}/guidelines.json`, { requireCors: true });
  assert.equal(guidelines.synthetic, true, `${service.name} fixture must be marked synthetic`);
  assert.equal(guidelines.publication?.fictional, true, `${service.name} fixture must be marked fictional`);
  console.log(`PASS: ${service.name} manifest, network, guidelines, JSON MIME type, and CORS`);
}

await waitForExactCommit();
await verifyApp();
for (const service of services) await verifyPublisher(service);

console.log(`PASS: all four distinct public HTTPS origins serve commit ${expectedSha} on ${expectedBranch}`);
