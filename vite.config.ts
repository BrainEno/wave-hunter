import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/// <reference types="vitest/config" />

/**
 * Enforcing Content-Security-Policy for the production document, injected at
 * build time (dev is unaffected so HMR keeps working).
 *
 * Rationale for each directive (see docs/PEER_SECURITY_REVIEW.md):
 * - `default-src 'none'` + explicit allows: everything not listed is denied.
 * - `script-src 'self'`: no inline scripts (the upstream runtime uses no
 *   `onclick=` handlers and Vite emits external bundles only).
 * - `style-src 'self' 'unsafe-inline'`: the vendored runtime templates six
 *   `style="…"` attributes; script cannot run via CSS and image exfiltration
 *   through CSS is closed by `img-src`.
 * - `worker-src 'self' blob:`: upstream's coded-tool sandbox starts a module
 *   worker from a host-fetched blob URL by design.
 * - `connect-src 'self' http: https:` — broad on purpose and documented: peer
 *   origins are user-entered at runtime, so CSP cannot enumerate them, and an
 *   omitted directive would fall back to `default-src 'none'` (blocking even
 *   same-origin fetches — found by the CSP browser test). Network egress
 *   policy (origin trust, credential strip, redirect ban, response cap) is
 *   enforced by the WaveHunter fetch guard, not by CSP; `file:`/`data:`
 *   connections stay blocked.
 * - `frame-src 'none'`: blocks hidden frames; the upstream site-action bridge
 *   would fail with its own honest framing error, which is intended here.
 * - `frame-ancestors` cannot be expressed in a meta tag; clickjacking is out
 *   of scope for this local demo and must be set as a response header if the
 *   app is ever hosted.
 */
const PRODUCTION_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' http: https:",
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const cspPlugin: Plugin = {
  name: 'wavehunter:production-csp',
  apply: 'build',
  transformIndexHtml(html: string): string {
    return html.replace(
      '</title>',
      `</title>\n    <meta http-equiv="Content-Security-Policy" content="${PRODUCTION_CSP}" />`,
    );
  },
};

// Production-friendly defaults: bind the dev server to all interfaces so the
// app is reachable from the preview proxy and any local container.
export default defineConfig({
  plugins: [react(), cspPlugin],
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    port: 5173,
    strictPort: false,
  },
  preview: {
    host: '0.0.0.0',
    allowedHosts: true,
    port: 4173,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/main.tsx', 'src/vite-env.d.ts'],
    },
  },
});
