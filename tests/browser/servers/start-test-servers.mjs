/**
 * Test-origin servers for the real-browser interoperability suite.
 *
 * Starts three HTTP servers on three DIFFERENT origins (distinct ports) — the
 * fourth origin (the app itself) is served by `vite preview` — so the Playwright
 * suite exercises genuine cross-origin HTTP, CORS and redirects:
 *
 *   :4611  peer origin      — the fictional Lantern Grove fixture (manifest,
 *                            network HOCON, guidelines.json) with CORS headers
 *                            and a /__control endpoint that flips attack modes
 *                            (manifest redirect, identity swap, oversize
 *                            artifact, malformed manifest).
 *   :4612  LLM router       — deterministic OpenAI-compatible /chat/completions
 *                            SSE endpoint used as the BYOK router for both the
 *                            top network and the fetched-and-run peer network.
 *   :4613  attacker origin  — redirect target for the hijack test; records every
 *                            request it receives at /__requests so tests can
 *                            prove the browser never followed the hijack.
 *
 * Control + introspection endpoints are host-only fixtures for assertions.
 */

import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const PEER_DIR = join(REPO_ROOT, 'public', 'fictional-peer');

export const PORTS = { peer: 4611, router: 4612, attacker: 4613 };

const PEER_MODES = [
  'normal',
  'redirect-manifest',
  'identity-swap',
  'oversize-artifact',
  'malformed-manifest',
  'artifact-html',
];

const peerState = { mode: 'normal', requests: [] };
const routerState = { mode: 'normal' };
const ROUTER_MODES = ['normal', 'sse-abort'];
const attackerRequests = [];

function readJsonFile(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function manifestForMode(mode) {
  const base = readJsonFile(join(PEER_DIR, 'agent-manifest.json'));
  if (mode === 'malformed-manifest') {
    // Missing the network the caller asked for + contradictory identity.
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

function guidelinesBody(mode) {
  if (mode === 'artifact-html') {
    // Same JSON text served with the wrong content type: the provenance layer
    // must reject it even though the bytes look like JSON.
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
    peerState.requests.push({
      path: url.pathname,
      authorization: req.headers.authorization ?? null,
      cookie: req.headers.cookie ?? null,
    });
    if (req.method === 'OPTIONS') {
      cors(res, req.headers.origin);
      res.writeHead(204);
      res.end();
      return;
    }
    if (url.pathname === '/__control' && req.method === 'POST') {
      const body = JSON.parse(await readBody(req));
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
    cors(res, req.headers.origin);
    if (url.pathname === '/agent-manifest.json') {
      if (peerState.mode === 'redirect-manifest') {
        // The hijack: send the browser to the attacker origin for the manifest.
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
      res.end(readFileSync(join(PEER_DIR, 'fictional_publisher.network.json'), 'utf8'));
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

function hasToolResults(messages) {
  return (messages ?? []).some((message) => message.role === 'tool');
}

function sse(res, payload) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

async function handleChatCompletions(req, res) {
  cors(res, req.headers.origin);
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }
  const body = JSON.parse(await readBody(req));
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  const model = body.model ?? 'wavehunter-test-mock';
  const messages = body.messages ?? [];

  // 1. A fetched-and-run peer front agent: its instructions describe the
  //    fictional publisher. Answer with the exact synthetic record.
  if (systemText(messages).includes('fictional publisher')) {
    if (routerState.mode === 'sse-abort') {
      // Partial network failure: send response headers plus one partial
      // chunk, then destroy the socket mid-stream.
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

  // 2. The top network after a tool result: summarize honestly — including
  //    failures, so the host never sees a fake success report.
  if (hasToolResults(messages)) {
    const toolText = (messages ?? [])
      .filter((message) => message.role === 'tool')
      .map((message) => String(message.content ?? ''))
      .join(' ');
    const failed = /Error from|Failed to fetch|Policy:|refusing/i.test(toolText);
    const summary = failed
      ? `The call to the peer network failed (${toolText.slice(0, 160)}). No synthetic guidelines were received; do not claim peer access or eligibility success.`
      : 'I called the requested network and received its synthetic guidelines record. The result below comes from the peer fixture; no action receipt is implied unless the browser shows one.';
    sse(res, {
      id: 'mock-2',
      model,
      choices: [{ index: 0, delta: { content: summary }, finish_reason: 'stop' }],
    });
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }

  // 3. Fixed local request: propose the search_opportunities site action as a
  //    CRUSE component, echoing an exact ref from the runtime action catalog.
  const localMatch = lastUserText(messages).includes('search_opportunities');
  const catalogRefs = [...systemText(messages).matchAll(/"ref":"([^"]+)"/g)].map(
    (match) => match[1],
  );
  const searchRef = catalogRefs.find((ref) => ref.includes('search_opportunities'));
  if (localMatch && searchRef !== undefined) {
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

  // 4. Otherwise, if tools are advertised, call the first one (peer hand-off).
  const firstTool = body.tools?.[0]?.function?.name;
  if (firstTool !== undefined) {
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
                id: `call_${firstTool}`,
                type: 'function',
                function: {
                  name: firstTool,
                  arguments: JSON.stringify({ request: lastUserText(messages).slice(0, 200) }),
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

  // 5. Default honest fallback.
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
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ mode: routerState.mode }));
      });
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
  await Promise.all([startPeerServer(), startRouterServer(), startAttackerServer()]);
  console.log(
    `test origins up: peer:${PORTS.peer} router:${PORTS.router} attacker:${PORTS.attacker}`,
  );
}

const invokedDirectly =
  process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (invokedDirectly) {
  await startTestServers();
  // Keep the process alive for Playwright's webServer.
  setInterval(() => undefined, 30_000);
}
