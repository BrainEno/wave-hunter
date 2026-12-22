/**
 * Shared helpers for the real-browser interoperability suite.
 *
 * The runtime is configured through its own supported tab-setup mechanism
 * (sessionStorage entries written before the app boots), never through URL
 * parameters: the router points at the deterministic OpenAI-compatible test
 * router origin and the BYOK key is a fake marker string whose travel is
 * asserted in the credential-isolation spec.
 */

import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const APP_ORIGIN = 'http://localhost:4173';
export const PEER_ORIGIN = 'http://localhost:4611';
export const ROUTER_ORIGIN = 'http://localhost:4612';
export const ATTACKER_ORIGIN = 'http://localhost:4613';
export const BRIARWOOD_ORIGIN = 'http://localhost:4614';
export const COPPER_HARBOR_ORIGIN = 'http://localhost:4615';

export const PEER_NETWORK_URL = `${PEER_ORIGIN}/fictional_publisher`;
export const BRIARWOOD_NETWORK_URL = `${BRIARWOOD_ORIGIN}/briarwood_speculative`;
export const COPPER_HARBOR_NETWORK_URL = `${COPPER_HARBOR_ORIGIN}/copper_harbor_poetry`;
export const FAKE_BYOK_KEY = 'wavehunter-e2e-fake-byok-key-123';

export type PeerMode =
  | 'normal'
  | 'redirect-manifest'
  | 'identity-swap'
  | 'oversize-artifact'
  | 'malformed-manifest'
  | 'artifact-html'
  | 'cors-block'
  | 'malformed-json'
  | 'unexpected-fields'
  | 'unsupported-protocol'
  | 'invalid-network'
  | 'missing-agent-ref'
  | 'circular-network'
  | 'budget-exhausted';

export type RouterMode =
  | 'normal'
  | 'sse-abort'
  | 'budget-loop'
  | 'skip-normalizer'
  | 'malformed-normalizer'
  | 'corrupt-normalizer';

/** Point the runtime at the test router + fake key via its tab-setup entries. */
export function installTestModelSetup(page: Page): void {
  void page.addInitScript(
    ([router, key]: [string, string]) => {
      sessionStorage.setItem('nsweb-byok-router', router);
      sessionStorage.setItem('nsweb-byok-tab-key', key);
    },
    [`${ROUTER_ORIGIN}/v1`, FAKE_BYOK_KEY],
  );
}

/** Inject a synthetic private-context sentinel into sessionStorage for tests. */
export function installPrivateContextSentinel(page: Page, sentinel: string): void {
  void page.addInitScript((value: string) => {
    sessionStorage.setItem(
      'wavehunter-test-sly-data',
      JSON.stringify({ private_author_notes: value, secret_draft_marker: value }),
    );
  }, sentinel);
}

export async function setPeerMode(mode: PeerMode, request: APIRequestContext): Promise<void> {
  await request.post(`${PEER_ORIGIN}/__control`, { data: { mode } });
}

export async function setRouterMode(mode: RouterMode, request: APIRequestContext): Promise<void> {
  await request.post(`${ROUTER_ORIGIN}/__control`, { data: { mode } });
}

export async function peerRequests(
  request: APIRequestContext,
  origin: string = PEER_ORIGIN,
): Promise<
  {
    path: string;
    method?: string;
    authorization: string | null;
    cookie: string | null;
    body?: string;
  }[]
> {
  const response = await request.get(`${origin}/__requests`);
  return (await response.json()) as {
    path: string;
    method?: string;
    authorization: string | null;
    cookie: string | null;
    body?: string;
  }[];
}

export async function resetNodeRequests(request: APIRequestContext, origin: string): Promise<void> {
  await request.post(`${origin}/__reset`);
}

export async function routerRequests(
  request: APIRequestContext,
): Promise<{ authorization: string | null; body: string }[]> {
  const response = await request.get(`${ROUTER_ORIGIN}/__requests`);
  return (await response.json()) as { authorization: string | null; body: string }[];
}

export async function attackerRequests(
  request: APIRequestContext,
): Promise<{ path: string; method: string }[]> {
  const response = await request.get(`${ATTACKER_ORIGIN}/__requests`);
  return (await response.json()) as { path: string; method: string }[];
}

/** Open the workbench and wait until the runtime is booted and hardened. */
export async function loadRuntime(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page).toHaveURL(new RegExp(`^${APP_ORIGIN}`));
  await page.getByRole('button', { name: 'Load official nsDeploy runtime' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Official nsDeploy runtime loaded' }),
  ).toBeVisible({
    timeout: 30_000,
  });
}

/**
 * Run the peer flow up to (and including) answering the explicit consent
 * dialog. Returns after the result region renders.
 */
export async function runPeerFlow(
  page: Page,
  decision: 'allow-once' | 'allow-session' | 'decline',
  networkUrl: string = PEER_NETWORK_URL,
): Promise<void> {
  const expectedOrigin = new URL(networkUrl).origin;
  await page.getByLabel('Fictional peer network HTTPS URL').fill(networkUrl);
  await page.getByRole('button', { name: 'Review peer destination and purpose' }).click();
  const consentCard = page.getByRole('group', { name: 'Peer contact consent' });
  await expect(consentCard).toContainText(expectedOrigin);
  await consentCard
    .getByRole('button', { name: 'Consent and run the fictional peer test' })
    .click();
  const dialog = page.getByTestId('consent-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(expectedOrigin);
  await dialog.getByTestId(`consent-${decision}`).click();
  const result = page.getByTestId('peer-result');
  await expect(result).toBeVisible({ timeout: 45_000 });
  // Wait for a terminal state (done or error), not just the running placeholder.
  await expect(result).not.toContainText('Starting the consent-gated peer delegation', {
    timeout: 60_000,
  });
}
