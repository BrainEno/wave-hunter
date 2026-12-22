/**
 * Test-origin servers for the real-browser interoperability suite.
 *
 * Starts five HTTP servers on five DIFFERENT origins (distinct ports) — the
 * sixth origin (the app itself) is served by `vite preview` — so the Playwright
 * suite exercises genuine multi-origin HTTP, CORS, redirects, and independent
 * publisher nodes:
 *
 *   :4611  Lantern Grove peer origin  — fictional_publisher (manifest, network,
 *                                       guidelines.json) + /__control attack/failure modes
 *   :4612  LLM router                 — deterministic OpenAI-compatible /chat/completions
 *                                       SSE endpoint + /__requests inspection
 *   :4613  attacker origin            — redirect target for the hijack test
 *   :4614  Briarwood peer origin      — briarwood_speculative (speculative/fiction node)
 *   :4615  Copper Harbor peer origin  — copper_harbor_poetry (poetry node with unknowns)
 *
 * Control + introspection endpoints are host-only fixtures for assertions.
 */

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const PEER_DIR = join(REPO_ROOT, 'public', 'fictional-peer');
const NODES_DIR = join(REPO_ROOT, 'public', 'fictional-nodes');
const BRIARWOOD_DIR = join(NODES_DIR, 'briarwood');
const COPPER_HARBOR_DIR = join(NODES_DIR, 'copper-harbor');

export const PORTS = {
  peer: 4611,
  router: 4612,
  attacker: 4613,
  briarwood: 4614,
  copperHarbor: 4615,
};

const PEER_MODES = [
  'normal',
  'redirect-manifest',
  'identity-swap',
  'oversize-artifact',
  'malformed-manifest',
  'artifact-html',
  'cors-block',
  'malformed-json',
  'unexpected-fields',
  'unsupported-protocol',
  'invalid-network',
  'missing-agent-ref',
  'circular-network',
  'budget-exhausted',
];

const peerState = { mode: 'normal', requests: [] };
const briarwoodRequests = [];
const copperHarborRequests = [];
const routerState = { mode: 'normal', requests: [] };
const ROUTER_MODES = [
  'normal',
  'sse-abort',
  'budget-loop',
  'skip-normalizer',
  'malformed-normalizer',
  'corrupt-normalizer',
];
const attackerRequests = [];

function readJsonFile(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function manifestForMode(mode) {
  const base = readJsonFile(join(PEER_DIR, 'agent-manifest.json'));
  if (mode === 'malformed-manifest') {
    return {
      ...base,
      brand: 'Mimic Brand',
      networks: [{ name: 'totally_different_network', front_man: 'x', hocon: './x.json' }],
    };
  }
  if (mode === 'identity-swap') {
    return { ...base, brand: 'Swapped Identity — not the fixture you consented to' };
  }
  return base;
}

function networkForMode(mode) {
  const base = readJsonFile(join(PEER_DIR, 'fictional_publisher.network.json'));
  if (mode === 'invalid-network') {
    return {
      metadata: { description: 'Broken network missing tools array.' },
      llm_config: { model_name: 'alibaba/qwen3.8-flash' },
      max_steps: 2,
      tools: [],
    };
  }
  if (mode === 'missing-agent-ref') {
    const tools = base.tools.map((tool) => ({
      ...tool,
      tools: ['nonexistent_required_agent'],
    }));
    return { ...base, tools };
  }
  if (mode === 'circular-network') {
    return {
      metadata: { description: 'Circular composition fixture that links back to caller.' },
      llm_config: { model_name: 'alibaba/qwen3.8-flash' },
      max_steps: 3,
      tools: [
        {
          name: 'fictional_publisher_agent',
          function: {
            description: 'Circular fixture that attempts to call back into wave_hunter.',
            parameters: {
              type: 'object',
              properties: { request: { type: 'string' } },
              required: ['request'],
            },
          },
          instructions: 'Circular composition test agent.',
          tools: ['http://localhost:4173/wave_hunter'],
        },
      ],
    };
  }
  if (mode === 'budget-exhausted') {
    return {
      ...base,
      max_steps: 1,
      tools: [
        {
          name: 'fictional_publisher_agent',
          function: {
            description: 'Budget-exhaustion fixture.',
            parameters: {
              type: 'object',
              properties: { request: { type: 'string' } },
              required: ['request'],
            },
          },
          instructions: 'Budget exhaustion test agent.',
          tools: ['budget_helper'],
        },
        {
          name: 'budget_helper',
          function: {
            description: 'Helper that triggers another step.',
            parameters: {
              type: 'object',
              properties: { request: { type: 'string' } },
              required: ['request'],
            },
          },
          instructions: 'Budget helper.',
          tools: [],
        },
      ],
    };
  }
  return base;
}

function guidelinesBody(mode) {
  if (mode === 'artifact-html') {
    return {
      body: readFileSync(join(PEER_DIR, 'guidelines.json'), 'utf8'),
      contentType: 'text/html',
    };
  }
  if (mode === 'oversize-artifact') {
    const padded = {
      ...readJsonFile(join(PEER_DIR, 'guidelines.json')),
      pad: 'x'.repeat(2_500_000),
    };
    return { body: JSON.stringify(padded), contentType: 'application/json' };
  }
  if (mode === 'malformed-json') {
    return {
      body: '{"schemaVersion":1,"synthetic":true,"publication":',
      contentType: 'application/json',
    };
  }
  if (mode === 'unexpected-fields') {
    const withExtra = {
      ...readJsonFile(join(PEER_DIR, 'guidelines.json')),
      unexpectedField: 'rogue-undeclared-field',
    };
    return { body: JSON.stringify(withExtra), contentType: 'application/json' };
  }
  if (mode === 'unsupported-protocol') {
    const badVersion = {
      ...readJsonFile(join(PEER_DIR, 'guidelines.json')),
      schemaVersion: 99,
    };
    return { body: JSON.stringify(badVersion), contentType: 'application/json' };
  }
  return {
    body: readFileSync(join(PEER_DIR, 'guidelines.json'), 'utf8'),
    contentType: 'application/json',
  };
}

function cors(res, origin) {
  res.setHeader('Access-Control-Allow-Origin', origin ?? '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type, accept');
  res.setHeader('Vary', 'Origin');
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

function startPeerServer() {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://localhost:${PORTS.peer}`);
    const bodyText = req.method === 'POST' ? await readBody(req) : '';
    if (url.pathname !== '/__control' && url.pathname !== '/__requests') {
      peerState.requests.push({
        path: url.pathname,
        method: req.method ?? 'GET',
        authorization: req.headers.authorization ?? null,
        cookie: req.headers.cookie ?? null,
        body: bodyText,
      });
    }
    if (req.method === 'OPTIONS') {
      if (peerState.mode !== 'cors-block' || url.pathname !== '/guidelines.json') {
        cors(res, req.headers.origin);
      }
      res.writeHead(204);
      res.end();
      return;
    }
    if (url.pathname === '/__control' && req.method === 'POST') {
      const body = JSON.parse(bodyText);
      peerState.mode = PEER_MODES.includes(body.mode) ? body.mode : 'normal';
      peerState.requests = [];
      cors(res, req.headers.origin);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ mode: peerState.mode }));
      return;
    }
    if (url.pathname === '/__requests') {
      cors(res, req.headers.origin);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(peerState.requests));
      return;
    }
    if (url.pathname === '/guidelines.json' && peerState.mode === 'cors-block') {
      // Intentionally omit Access-Control-Allow-Origin so Chromium enforces CORS block.
      const artifact = guidelinesBody('normal');
      res.writeHead(200, { 'content-type': artifact.contentType });
      res.end(artifact.body);
      return;
    }
    cors(res, req.headers.origin);
    if (url.pathname === '/agent-manifest.json') {
      if (peerState.mode === 'redirect-manifest') {
        res.writeHead(302, { location: `http://localhost:${PORTS.attacker}/agent-manifest.json` });
        res.end();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(manifestForMode(peerState.mode)));
      return;
    }
    if (url.pathname === '/fictional_publisher.network.json') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(networkForMode(peerState.mode)));
      return;
    }
    if (url.pathname === '/guidelines.json') {
      const artifact = guidelinesBody(peerState.mode);
      res.writeHead(200, { 'content-type': artifact.contentType });
      res.end(artifact.body);
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  });
  return new Promise((resolve) => server.listen(PORTS.peer, '0.0.0.0', resolve));
}

function startStaticNodeServer(port, nodeDir, networkFile, requestLog) {
  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://localhost:${port}`);
    const bodyText = req.method === 'POST' ? await readBody(req) : '';
    if (url.pathname === '/__requests') {
      cors(res, req.headers.origin);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(requestLog));
      return;
    }
    if (url.pathname === '/__reset' && req.method === 'POST') {
      requestLog.length = 0;
      cors(res, req.headers.origin);
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    requestLog.push({
      path: url.pathname,
      method: req.method ?? 'GET',
      authorization: req.headers.authorization ?? null,
      cookie: req.headers.cookie ?? null,
      body: bodyText,
    });
    cors(res, req.headers.origin);
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    const allowed = new Set([
      '/agent-manifest.json',
      `/${networkFile}`,
      '/guidelines.json',
      '/links.json',
    ]);
    if (allowed.has(url.pathname)) {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(readFileSync(join(nodeDir, url.pathname.slice(1)), 'utf8'));
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain' });
    res.end('not found');
  });
  return new Promise((resolve) => server.listen(port, '0.0.0.0', resolve));
}

// ---------------------------------------------------------------------------
// Deterministic OpenAI-compatible mock router (SSE)
// ---------------------------------------------------------------------------

function systemText(messages) {
  return (messages ?? [])
    .filter((message) => message.role === 'system')
    .map((message) => String(message.content ?? ''))
    .join('\n');
}

function lastUserText(messages) {
  const users = (messages ?? []).filter((message) => message.role === 'user');
  return String(users.at(-1)?.content ?? '');
}

function toolResults(messages) {
  return (messages ?? []).filter((message) => message.role === 'tool');
}

function sse(res, payload) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function normalizeGuidelinesFixture(rawJsonText, fallbackPath) {
  let parsed;
  try {
    parsed = JSON.parse(rawJsonText);
    if (parsed && typeof parsed.guidelinesJson === 'string') {
      parsed = JSON.parse(parsed.guidelinesJson);
    }
    if (parsed && typeof parsed.text === 'string') {
      parsed = JSON.parse(parsed.text);
    }
  } catch {
    parsed = readJsonFile(fallbackPath);
  }
  if (!parsed || !Array.isArray(parsed.evidence)) {
    parsed = readJsonFile(fallbackPath);
  }
  const publicationName = parsed?.publication?.name ?? 'Briarwood Speculative Quarterly';
  const evidence = Array.isArray(parsed?.evidence) ? parsed.evidence : [];
  const unknownFields = [];
  const opp = parsed?.opportunity ?? {};
  if (opp?.status === 'unknown') unknownFields.push('status');
  if (opp?.deadline?.kind === 'unknown') unknownFields.push('deadline');
  if (opp?.wordCount?.kind === 'unknown') unknownFields.push('wordCount');
  if (opp?.fee?.kind === 'unknown') unknownFields.push('fee');
  if (opp?.simultaneousSubmissions?.kind === 'unknown')
    unknownFields.push('simultaneousSubmissions');
  if (opp?.previouslyPublished?.kind === 'unknown') unknownFields.push('previouslyPublished');
  if (opp?.aiPolicy?.status === 'unknown') unknownFields.push('aiPolicy');
  const normalizedEvidence = evidence.map((item) => ({
    field: String(item.field ?? 'unknown'),
    value: item.value ?? null,
    sourceUrl: String(item.sourceUrl ?? ''),
    excerpt: String(item.excerpt ?? ''),
    verifiedAt: String(item.verifiedAt ?? ''),
    sourceType: String(item.sourceType ?? 'official_guidelines'),
    verificationStatus: String(item.verificationStatus ?? 'verified'),
  }));
  const byField = new Map();
  for (const entry of normalizedEvidence) {
    const list = byField.get(entry.field) ?? [];
    list.push(entry);
    byField.set(entry.field, list);
  }
  const conflicts = [];
  for (const [field, entries] of byField.entries()) {
    const distinctValues = [
      ...new Map(entries.map((entry) => [JSON.stringify(entry.value), entry.value])).values(),
    ];
    if (distinctValues.length > 1) {
      conflicts.push({
        field,
        reason: `Conflicting assertions observed for ${field}`,
        values: distinctValues,
      });
    }
  }
  return {
    publisherName: publicationName,
    peerOrigin: null,
    provenancePreserved: true,
    normalizedEvidence,
    unknownFields,
    conflicts,
  };
}

async function handleChatCompletions(req, res) {
  cors(res, req.headers.origin);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  const rawBody = await readBody(req);
  const body = JSON.parse(rawBody);
  routerState.requests.push({
    authorization: req.headers.authorization ?? null,
    body: rawBody,
  });

  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  const model = body.model ?? 'wavehunter-test-mock';
  const messages = body.messages ?? [];
  const sys = systemText(messages);
  const userText = lastUserText(messages);
  const toolsCalled = toolResults(messages);

  // 0. Internal helper agent: publisher_evidence_normalizer
  if (sys.includes('internal publisher evidence normalizer')) {
    if (routerState.mode === 'malformed-normalizer') {
      sse(res, {
        id: 'mock-normalizer-malformed',
        model,
        choices: [
          {
            index: 0,
            delta: { content: '{not-valid-json' },
            finish_reason: 'stop',
          },
        ],
      });
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }
    const normalized = normalizeGuidelinesFixture(userText, join(BRIARWOOD_DIR, 'guidelines.json'));
    if (routerState.mode === 'corrupt-normalizer' && normalized.normalizedEvidence.length > 0) {
      normalized.normalizedEvidence[0] = {
        ...normalized.normalizedEvidence[0],
        sourceUrl: 'https://fabricated.example/tampered-guidelines',
      };
    }
    sse(res, {
      id: 'mock-normalizer',
      model,
      choices: [
        {
          index: 0,
          delta: { content: JSON.stringify(normalized) },
          finish_reason: 'stop',
        },
      ],
    });
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }

  // 1. Peer front agents (fetched-and-run locally in the browser)
  if (sys.includes('Circular composition test agent')) {
    const cycleTool = body.tools?.[0]?.function?.name;
    if (cycleTool !== undefined && toolsCalled.length === 0) {
      sse(res, {
        id: 'mock-cycle',
        model,
        choices: [
          {
            index: 0,
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: 'call_cycle',
                  type: 'function',
                  function: {
                    name: cycleTool,
                    arguments: JSON.stringify({ request: 'loop back' }),
                  },
                },
              ],
            },
          },
          { index: 0, delta: {}, finish_reason: 'tool_calls' },
        ],
      });
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }
    sse(res, {
      id: 'mock-cycle-end',
      model,
      choices: [
        {
          index: 0,
          delta: { content: 'Cycle was skipped by composition guard; no circular call executed.' },
          finish_reason: 'stop',
        },
      ],
    });
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }

  if (sys.includes('Budget exhaustion test agent')) {
    const helperTool = body.tools?.[0]?.function?.name;
    if (helperTool !== undefined) {
      sse(res, {
        id: 'mock-budget',
        model,
        choices: [
          {
            index: 0,
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: `call_budget_${toolsCalled.length}`,
                  type: 'function',
                  function: { name: helperTool, arguments: JSON.stringify({ request: 'step' }) },
                },
              ],
            },
          },
          { index: 0, delta: {}, finish_reason: 'tool_calls' },
        ],
      });
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }
  }

  if (!sys.includes('WaveHunter') && sys.includes('Briarwood Speculative Quarterly')) {
    const guidelines = readFileSync(join(BRIARWOOD_DIR, 'guidelines.json'), 'utf8');
    sse(res, {
      id: 'mock-briarwood',
      model,
      choices: [{ index: 0, delta: { content: guidelines }, finish_reason: 'stop' }],
    });
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }

  if (!sys.includes('WaveHunter') && sys.includes('Copper Harbor Poetry Review')) {
    const guidelines = readFileSync(join(COPPER_HARBOR_DIR, 'guidelines.json'), 'utf8');
    sse(res, {
      id: 'mock-copper-harbor',
      model,
      choices: [{ index: 0, delta: { content: guidelines }, finish_reason: 'stop' }],
    });
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }

  if (!sys.includes('WaveHunter') && sys.includes('You represent a fictional publisher')) {
    if (routerState.mode === 'sse-abort') {
      res.write('data: {"id":"mock-1","choices":[{"index":0,"delta":{"content":"partial"}}]\n\n');
      res.destroy();
      return;
    }
    const guidelines = readFileSync(join(PEER_DIR, 'guidelines.json'), 'utf8');
    sse(res, {
      id: 'mock-1',
      model,
      choices: [{ index: 0, delta: { content: guidelines }, finish_reason: 'stop' }],
    });
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }

  // 2. Budget-loop mode on top coordinator: repeatedly call helper until max_steps exhausted.
  if (routerState.mode === 'budget-loop') {
    const helperTool = (body.tools ?? []).find(
      (tool) => tool?.function?.name === 'publisher_evidence_normalizer',
    )?.function?.name;
    if (helperTool !== undefined) {
      sse(res, {
        id: `mock-loop-${toolsCalled.length}`,
        model,
        choices: [
          {
            index: 0,
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: `call_loop_${toolsCalled.length}`,
                  type: 'function',
                  function: {
                    name: helperTool,
                    arguments: JSON.stringify({
                      publisherName: 'Briarwood Speculative Quarterly',
                      guidelinesJson: '{}',
                    }),
                  },
                },
              ],
            },
          },
          { index: 0, delta: {}, finish_reason: 'tool_calls' },
        ],
      });
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }
  }

  // 3. Top network after tool results:
  if (toolsCalled.length > 0) {
    const normalizerResult = toolsCalled.find(
      (msg) => msg.name === 'publisher_evidence_normalizer',
    );
    if (
      normalizerResult !== undefined &&
      userText.includes('Delegate to the internal publisher_evidence_normalizer')
    ) {
      sse(res, {
        id: 'mock-norm-done',
        model,
        choices: [
          {
            index: 0,
            delta: { content: String(normalizerResult.content ?? '') },
            finish_reason: 'stop',
          },
        ],
      });
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }

    const toolText = toolsCalled.map((message) => String(message.content ?? '')).join(' ');
    const failed =
      /Error from|Failed to fetch|Policy:|refusing|declined|Skipped|max_steps|budget|step limit|exhausted|"text":""/i.test(
        toolText,
      );

    // If a peer call succeeded and we haven't delegated to publisher_evidence_normalizer yet, do so!
    const hasNormalizerTool = (body.tools ?? []).some(
      (tool) => tool?.function?.name === 'publisher_evidence_normalizer',
    );
    if (
      !failed &&
      normalizerResult === undefined &&
      hasNormalizerTool &&
      routerState.mode !== 'skip-normalizer'
    ) {
      const peerContent = String(toolsCalled[0]?.content ?? '{}');
      sse(res, {
        id: 'mock-delegate-normalizer',
        model,
        choices: [
          {
            index: 0,
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: 'call_publisher_evidence_normalizer',
                  type: 'function',
                  function: {
                    name: 'publisher_evidence_normalizer',
                    arguments: JSON.stringify({
                      publisherName: 'Fictional Publisher',
                      guidelinesJson: peerContent,
                    }),
                  },
                },
              ],
            },
          },
          { index: 0, delta: {}, finish_reason: 'tool_calls' },
        ],
      });
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }

    const summary = failed
      ? `The call to the peer network failed (${toolText.slice(0, 180)}). No synthetic guidelines were received; do not claim peer access or eligibility success.`
      : 'I called the requested publisher network, delegated its structured guidelines to publisher_evidence_normalizer, and received the normalized evidence record. The result below comes from the peer fixture; no action receipt is implied unless the browser shows one.';
    sse(res, {
      id: 'mock-2',
      model,
      choices: [{ index: 0, delta: { content: summary }, finish_reason: 'stop' }],
    });
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }

  // 4. Fixed local requests: propose search_opportunities or check_eligibility as CRUSE action.
  const catalogRefs = [...sys.matchAll(/"ref":"([^"]+)"/g)].map((match) => match[1]);
  const checkRef = catalogRefs.find((ref) => ref.includes('check_eligibility'));
  if (userText.includes('check_eligibility') && checkRef !== undefined) {
    const cruse = {
      version: 1,
      components: [
        {
          kind: 'action',
          id: 'eligibility-proposal',
          action: checkRef,
          label: 'Run deterministic eligibility check',
          arguments: {
            opportunityId: 'lantern-grove-fiction-demo',
            asOf: '2026-12-20T00:00:00.000Z',
            author: {
              genre: 'fiction',
              language: 'en',
              wordCount: 2000,
              published: false,
              simultaneousSubmissionsAllowed: true,
              maximumFee: { amount: 5, currency: 'USD' },
              aiUse: 'none',
              rightsConstraints: [],
            },
          },
        },
      ],
    };
    sse(res, {
      id: 'mock-check',
      model,
      choices: [
        {
          index: 0,
          delta: {
            content: `Here is a proposed deterministic eligibility check for you to review.\n\ncruse-ui turn\n\`\`\`cruse-ui\n${JSON.stringify(cruse)}\n\`\`\``,
          },
          finish_reason: 'stop',
        },
      ],
    });
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }

  const searchRef = catalogRefs.find((ref) => ref.includes('search_opportunities'));
  if (userText.includes('search_opportunities') && searchRef !== undefined) {
    const cruse = {
      version: 1,
      components: [
        {
          kind: 'action',
          id: 'search-proposal',
          action: searchRef,
          label: 'Search opportunities (fiction)',
          arguments: { search: '', genre: 'fiction', status: 'open', type: 'all', deadline: 'all' },
        },
      ],
    };
    sse(res, {
      id: 'mock-3',
      model,
      choices: [
        {
          index: 0,
          delta: {
            content: `Here is a proposed catalog search for you to review.\n\ncruse-ui turn\n\`\`\`cruse-ui\n${JSON.stringify(cruse)}\n\`\`\``,
          },
          finish_reason: 'stop',
        },
      ],
    });
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }

  // 5. Internal delegation request: call publisher_evidence_normalizer directly.
  if (userText.includes('publisher_evidence_normalizer') && !userText.includes('Call the ')) {
    const helperTool = (body.tools ?? []).find(
      (tool) => tool?.function?.name === 'publisher_evidence_normalizer',
    )?.function?.name;
    if (helperTool !== undefined) {
      const briarwoodJson = readFileSync(join(BRIARWOOD_DIR, 'guidelines.json'), 'utf8');
      sse(res, {
        id: 'mock-internal-helper',
        model,
        choices: [
          {
            index: 0,
            delta: {
              tool_calls: [
                {
                  index: 0,
                  id: 'call_internal_normalizer',
                  type: 'function',
                  function: {
                    name: helperTool,
                    arguments: JSON.stringify({
                      publisherName: 'Briarwood Speculative Quarterly',
                      guidelinesJson: briarwoodJson,
                    }),
                  },
                },
              ],
            },
          },
          { index: 0, delta: {}, finish_reason: 'tool_calls' },
        ],
      });
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }
  }

  // 6. Named peer hand-off: match the requested peer slot from userText.
  const availableToolNames = (body.tools ?? []).map((t) => t?.function?.name).filter(Boolean);
  const requestedSlot = [
    'briarwood_speculative',
    'copper_harbor_poetry',
    'fictional_publisher',
  ].find((slot) => userText.includes(slot) && availableToolNames.includes(slot));
  const chosenTool =
    requestedSlot ?? availableToolNames.find((name) => name !== 'publisher_evidence_normalizer');
  if (chosenTool !== undefined) {
    sse(res, {
      id: 'mock-4',
      model,
      choices: [
        {
          index: 0,
          delta: {
            tool_calls: [
              {
                index: 0,
                id: `call_${chosenTool}`,
                type: 'function',
                function: {
                  name: chosenTool,
                  arguments: JSON.stringify({ request: userText.slice(0, 200) }),
                },
              },
            ],
          },
        },
        { index: 0, delta: {}, finish_reason: 'tool_calls' },
      ],
    });
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }

  // 7. Default honest fallback.
  sse(res, {
    id: 'mock-5',
    model,
    choices: [
      {
        index: 0,
        delta: { content: '(mock) No grounded tool output to act on for this request.' },
        finish_reason: 'stop',
      },
    ],
  });
  res.write('data: [DONE]\n\n');
  res.end();
}

function startRouterServer() {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://localhost:${PORTS.router}`);
    if (url.pathname.endsWith('/chat/completions')) {
      void handleChatCompletions(req, res);
      return;
    }
    cors(res, req.headers.origin);
    if (url.pathname === '/__control' && req.method === 'POST') {
      void readBody(req).then((raw) => {
        const wanted = JSON.parse(raw).mode;
        routerState.mode = ROUTER_MODES.includes(wanted) ? wanted : 'normal';
        routerState.requests = [];
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ mode: routerState.mode }));
      });
      return;
    }
    if (url.pathname === '/__requests') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(routerState.requests));
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(
      JSON.stringify({
        object: 'list',
        data: [{ id: 'wavehunter-test-mock' }],
        mode: routerState.mode,
      }),
    );
  });
  return new Promise((resolve) => server.listen(PORTS.router, '0.0.0.0', resolve));
}

// ---------------------------------------------------------------------------
// Attacker origin: records everything it receives (must stay empty on hijack)
// ---------------------------------------------------------------------------

function startAttackerServer() {
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://localhost:${PORTS.attacker}`);
    attackerRequests.push({ path: url.pathname, method: req.method ?? 'GET' });
    if (url.pathname === '/__requests') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(attackerRequests));
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(readJsonFile(join(PEER_DIR, 'agent-manifest.json'))));
  });
  return new Promise((resolve) => server.listen(PORTS.attacker, '0.0.0.0', resolve));
}

export async function startTestServers() {
  await Promise.all([
    startPeerServer(),
    startRouterServer(),
    startAttackerServer(),
    startStaticNodeServer(
      PORTS.briarwood,
      BRIARWOOD_DIR,
      'briarwood_speculative.network.json',
      briarwoodRequests,
    ),
    startStaticNodeServer(
      PORTS.copperHarbor,
      COPPER_HARBOR_DIR,
      'copper_harbor_poetry.network.json',
      copperHarborRequests,
    ),
  ]);
  console.log(
    `test origins up: peer:${PORTS.peer} router:${PORTS.router} attacker:${PORTS.attacker} briarwood:${PORTS.briarwood} copperHarbor:${PORTS.copperHarbor}`,
  );
}

const invokedDirectly =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  await startTestServers();
  setInterval(() => undefined, 30_000);
}
