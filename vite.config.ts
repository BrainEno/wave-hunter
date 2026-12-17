import path from 'node:path';
import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

/// <reference types="vitest/config" />

const root = path.resolve(__dirname);

// Production-friendly defaults: bind the dev server to all interfaces so the
// app is reachable from the preview proxy and any local container.
//
// The nsDeploy browser runtime lives under runtime/ (upstream code, kept out of
// the app's TypeScript strictness and lint scope). Map /runtime/ imports to
// that directory, and serve the directory in dev so the sandbox worker URL
// (/runtime/sandbox-worker.js) resolves before the build copies it into dist/.

function serveRuntimeDir() {
  return {
    name: 'wave-hunter:serve-runtime',
    configureServer(server: import('vite').ViteDevServer) {
      server.middlewares.use(
        (req: IncomingMessage, res: ServerResponse, next: (err?: unknown) => void) => {
          const url = req.url ?? '';
          if (url.startsWith('/runtime/')) {
            const filePath = path.resolve(root, 'runtime', url.slice('/runtime/'.length));
            try {
              if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
                res.statusCode = 404;
                res.end('not found');
                return;
              }
              const ext = path.extname(filePath).toLowerCase();
              res.setHeader(
                'Content-Type',
                ext === '.js' || ext === '.mjs'
                  ? 'application/javascript'
                  : ext === '.json'
                    ? 'application/json'
                    : 'application/octet-stream',
              );
              createReadStream(filePath).pipe(res);
              return;
            } catch {
              res.statusCode = 404;
              res.end('not found');
              return;
            }
          }
          next();
        },
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), serveRuntimeDir()],
  resolve: {
    alias: [
      {
        find: /^\/runtime\/(.*)$/,
        replacement: path.resolve(root, 'runtime/$1'),
      },
    ],
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: false,
    // The Arena preview proxy reaches the dev server under a
    // {port}-{sandboxId}.e2b.app host; allow it so the live preview works.
    allowedHosts: true,
  },
  preview: {
    host: '0.0.0.0',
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
