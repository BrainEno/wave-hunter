import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';

let peerServer: Server;
let otherServer: Server;
let peerOrigin: string;
let otherOrigin: string;
const observedHeaders: Array<Record<string, string | string[] | undefined>> = [];
let otherOriginRequestCount = 0;

function listen(server: Server): Promise<number> {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port));
  });
}

test.beforeAll(async () => {
  peerServer = createServer((request, response) => {
    observedHeaders.push(request.headers);
    response.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:4173');
    response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
    response.setHeader('Access-Control-Allow-Headers', 'accept');
    if (request.method === 'OPTIONS') {
      response.writeHead(204).end();
      return;
    }
    if (request.url === '/redirect') {
      response.writeHead(302, { location: `${otherOrigin}/guidelines.json` }).end();
      return;
    }
    if (request.url === '/oversized') {
      response.setHeader('Content-Type', 'application/json');
      response.writeHead(200).end(JSON.stringify({ text: 'x'.repeat(70 * 1024) }));
      return;
    }
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.writeHead(200).end(
      JSON.stringify({
        schemaVersion: 1,
        synthetic: true,
        publication: { name: 'Fixture Press', fictional: true },
        opportunity: { title: 'Example', verificationStatus: 'verified' },
        evidence: [{ field: 'deadline', verificationStatus: 'verified' }],
      }),
    );
  });
  otherServer = createServer((_request, response) => {
    otherOriginRequestCount += 1;
    response.setHeader('Access-Control-Allow-Origin', 'http://127.0.0.1:4173');
    response.setHeader('Content-Type', 'application/json');
    response.writeHead(200).end('{"unexpected":true}');
  });
  const peerPort = await listen(peerServer);
  const otherPort = await listen(otherServer);
  peerOrigin = `http://127.0.0.1:${peerPort}`;
  otherOrigin = `http://127.0.0.1:${otherPort}`;
});

test.afterAll(async () => {
  await Promise.all(
    [peerServer, otherServer].map(
      (server) =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        }),
    ),
  );
});

test('Chromium enforces reviewed one-shot origin consent, redirect denial, bounded JSON, and peer provenance', async ({
  page,
}) => {
  observedHeaders.length = 0;
  otherOriginRequestCount = 0;
  await page.goto('/');
  await page.context().addCookies([
    {
      name: 'wavehunter_session',
      value: 'browser-test-only-secret',
      domain: '127.0.0.1',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  const headlessDecision = await page.evaluate(async () => {
    const { Engine } = await import('/runtime/engine.js');
    return new Engine({ originUrl: location.origin }).requestConsent({
      peerOrigin: '127.0.0.1:4174',
      peerLabel: 'unapproved peer',
      kind: 'network',
    });
  });
  expect(headlessDecision).toBe('decline');
  await page.evaluate(
    async ({ approvedOrigin, redirectUrl, oversizedUrl }) => {
      const security = await import('/src/agent/peerSecurity.ts');
      const { Engine } = await import('/runtime/engine.js');
      const { ActionRegistry } = await import('/runtime/actions.js');
      const root = document.createElement('main');
      root.innerHTML = `
      <h1>Peer consent review</h1>
      <p>Review target: <strong data-origin></strong></p>
      <button type="button" data-review>Review peer</button>
      <section hidden data-consent>
        <p>Contact ${approvedOrigin} for synthetic public guidance only.</p>
        <button type="button" data-approve>Consent once</button>
        <button type="button" data-cancel>Cancel</button>
      </section>
      <section hidden data-runtime-consent>
        <p data-runtime-request></p>
        <button type="button" data-runtime-allow>Allow this network request</button>
        <button type="button" data-runtime-decline>Decline network request</button>
      </section>
      <button type="button" data-redirect>Try redirect</button>
      <button type="button" data-large>Try oversized artifact</button>
      <button type="button" data-retry>Retry after failure</button>
      <output aria-live="polite"></output>`;
      document.body.replaceChildren(root);
      root.querySelector('[data-origin]')!.textContent = approvedOrigin;
      const output = root.querySelector('output')!;
      const consent = root.querySelector<HTMLElement>('[data-consent]')!;
      let gate: ReturnType<typeof security.createPeerConsentGate> | undefined;
      let engine: InstanceType<typeof Engine> | undefined;
      let finishRuntimeConsent: ((decision: string) => void) | undefined;
      const runtimeConsent = root.querySelector<HTMLElement>('[data-runtime-consent]')!;
      root.querySelector('[data-review]')!.addEventListener('click', () => {
        gate = security.createPeerConsentGate(approvedOrigin);
        engine = new Engine({ originUrl: location.origin });
        engine.onConsent = (info) => {
          if (gate?.decide(info) !== 'allow') return 'decline';
          root.querySelector('[data-runtime-request]')!.textContent =
            `${info.peerOrigin}: ${info.requestText || '(no request detail)'}`;
          runtimeConsent.hidden = false;
          return new Promise((resolve) => {
            finishRuntimeConsent = resolve;
          });
        };
        consent.hidden = false;
      });
      root.querySelector('[data-runtime-allow]')!.addEventListener('click', () => {
        runtimeConsent.hidden = true;
        finishRuntimeConsent?.('allow');
        finishRuntimeConsent = undefined;
      });
      root.querySelector('[data-runtime-decline]')!.addEventListener('click', () => {
        runtimeConsent.hidden = true;
        finishRuntimeConsent?.('decline');
        finishRuntimeConsent = undefined;
      });
      root.querySelector('[data-cancel]')!.addEventListener('click', () => {
        gate?.revoke();
        gate = undefined;
        engine = undefined;
        consent.hidden = true;
        output.textContent = 'Consent cancelled';
      });
      root.querySelector('[data-approve]')!.addEventListener('click', async () => {
        gate?.approveOnce();
        const target = new URL(approvedOrigin);
        const consentInfo = {
          peerOrigin: target.host,
          peerLabel: 'Browser test peer',
          kind: 'network',
          requestText: 'Fetch the fixed synthetic public-guidelines test artifact.',
        };
        const decision = await engine?.requestConsent(consentInfo);
        const repeatedDecision = await engine?.requestConsent(consentInfo);
        if (decision !== 'allow' || repeatedDecision !== 'decline') {
          output.textContent = 'Denied';
          return;
        }
        try {
          const artifact = await security.fetchPeerJson(
            new URL(`${approvedOrigin}/guidelines.json`),
          );
          const payload = artifact as { evidence: readonly unknown[] };
          const evidence = security.markPeerEvidenceUnverified(payload.evidence);
          const registry = new ActionRegistry();
          const action = registry.register(
            { base: location.origin, network: 'browser-security' },
            {
              name: 'recordPeerArtifact',
              description: 'Record remote artifact provenance without verifying its claims.',
              inputSchema: {
                type: 'object',
                properties: { origin: { type: 'string' } },
                required: ['origin'],
                additionalProperties: false,
              },
              effect: 'read',
              availability: 'local-only',
              execute: ({ origin }: { origin: string }) => ({
                sourceOrigin: origin,
                outcome: 'unverified',
              }),
            },
          );
          const plan = registry.prepare({
            kind: 'action',
            action,
            arguments: { origin: approvedOrigin },
          });
          const receipts = await registry.execute(plan, async () => true, 'peer-artifact-turn');
          output.textContent = JSON.stringify({
            source: approvedOrigin,
            evidence,
            receipt: receipts?.[0],
          });
        } catch (error) {
          output.textContent = error instanceof Error ? error.message : 'Request failed';
        } finally {
          gate?.revoke();
          gate = undefined;
          consent.hidden = true;
        }
      });
      root.querySelector('[data-redirect]')!.addEventListener('click', async () => {
        try {
          await security.fetchPeerJson(new URL(redirectUrl));
          output.textContent = 'Unexpected redirect success';
        } catch {
          output.textContent = 'Redirect refused';
        }
      });
      root.querySelector('[data-large]')!.addEventListener('click', async () => {
        try {
          await security.fetchPeerJson(new URL(oversizedUrl));
          output.textContent = 'Unexpected oversized success';
        } catch {
          output.textContent = 'Oversized response refused';
        }
      });
      root.querySelector('[data-retry]')!.addEventListener('click', async () => {
        gate = security.createPeerConsentGate(approvedOrigin);
        gate.approveOnce();
        const decision = gate.decide({ peerOrigin: approvedOrigin, kind: 'network' });
        gate.revoke();
        output.textContent =
          decision === 'allow' ? 'Recovered with fresh one-shot consent' : 'Recovery denied';
      });
    },
    {
      approvedOrigin: peerOrigin,
      redirectUrl: `${peerOrigin}/redirect`,
      oversizedUrl: `${peerOrigin}/oversized`,
    },
  );

  await page.getByRole('button', { name: 'Review peer' }).click();
  await expect(
    page.getByText(`Contact ${peerOrigin} for synthetic public guidance only.`),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('output')).toHaveText('Consent cancelled');

  await page.getByRole('button', { name: 'Review peer' }).click();
  await page.getByRole('button', { name: 'Consent once' }).click();
  await expect(page.locator('[data-runtime-consent]')).toBeVisible();
  await expect(page.locator('[data-runtime-request]')).toContainText(
    'Fetch the fixed synthetic public-guidelines test artifact.',
  );
  await page.getByRole('button', { name: 'Allow this network request' }).click();
  await expect(page.locator('output')).toContainText('"status":"succeeded"');
  await expect(page.locator('output')).toContainText('"requestId":"peer-artifact-turn:0"');
  await expect(page.locator('output')).toContainText('"verificationStatus":"disputed"');
  await expect(page.locator('output')).toContainText(`"sourceOrigin":"${peerOrigin}"`);

  await page.getByRole('button', { name: 'Try redirect' }).click();
  await expect(page.locator('output')).toHaveText('Redirect refused');
  expect(otherOriginRequestCount).toBe(0);
  await page.getByRole('button', { name: 'Try oversized artifact' }).click();
  await expect(page.locator('output')).toHaveText('Oversized response refused');
  await page.getByRole('button', { name: 'Retry after failure' }).click();
  await expect(page.locator('output')).toHaveText('Recovered with fresh one-shot consent');

  expect(observedHeaders.length).toBeGreaterThan(0);
  for (const headers of observedHeaders) {
    expect(headers['authorization']).toBeUndefined();
    expect(headers['cookie']).toBeUndefined();
  }
});
