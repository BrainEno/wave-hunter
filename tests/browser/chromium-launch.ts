/**
 * Real-Chromium launcher for the WaveHunter interoperability suite.
 *
 * The browser binary comes from the `@sparticuz/chromium` npm package (the
 * binary ships inside the npm tarball), so the suite never depends on a
 * browser-download CDN and runs identically in the sandbox and in CI.
 *
 * Security note: the package's default Chromium args include flags that
 * DISABLE browser security semantics (`--disable-web-security`,
 * `--allow-running-insecure-content`, `--disable-site-isolation-trials`).
 * Those are stripped here — the whole point of this suite is to verify real
 * CORS/origin behavior — while the container-required flags (`--no-sandbox`,
 * `--disable-setuid-sandbox`) are kept.
 */

import { brotliDecompressSync } from 'node:zlib';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import chromiumPackage from '@sparticuz/chromium';

const THIS_DIR = dirname(fileURLToPath(import.meta.url));

/** Flags that would invalidate the security tests if left enabled. */
const FORBIDDEN_ARGS = new Set([
  '--disable-web-security',
  '--allow-running-insecure-content',
  '--disable-site-isolation-trials',
  "--headless='shell'",
  // Lambda-specific process flags: they make multi-page/multi-context runs
  // unstable outside AWS Lambda and are not needed on normal hosts.
  '--single-process',
  '--no-zygote',
]);

let libsPrepared = false;

/**
 * Extract the bundled NSS/NSPR shared libraries (the npm package only extracts
 * them on AWS Lambda) and prepend them to LD_LIBRARY_PATH so Chromium starts
 * on hosts without system NSS — including CI containers. Idempotent.
 */
function prepareSharedLibraries(): void {
  if (libsPrepared) return;
  libsPrepared = true;
  const binDir = join(THIS_DIR, '..', '..', 'node_modules', '@sparticuz', 'chromium', 'bin');
  const libDirs: string[] = [];
  for (const name of ['al2', 'al2023']) {
    const tarSource = join(binDir, `${name}.tar.br`);
    const target = join(tmpdir(), name);
    if (!existsSync(tarSource)) continue;
    if (!existsSync(join(target, 'lib'))) {
      mkdirSync(target, { recursive: true });
      const tarPath = join(tmpdir(), `${name}.tar`);
      writeFileSync(tarPath, brotliDecompressSync(readFileSync(tarSource)));
      execFileSync('tar', ['-xf', tarPath, '-C', target]);
      try {
        execFileSync('rm', ['-f', tarPath]);
      } catch {
        /* non-fatal */
      }
    }
    if (existsSync(join(target, 'lib'))) libDirs.push(join(target, 'lib'));
  }
  if (libDirs.length > 0) {
    const existing = process.env['LD_LIBRARY_PATH'] ?? '';
    const missing = libDirs.filter((dir) => !existing.split(':').includes(dir));
    if (missing.length > 0) {
      process.env['LD_LIBRARY_PATH'] = [...missing, existing].filter(Boolean).join(':');
    }
  }
}

export interface ChromiumLaunchOptions {
  readonly executablePath: string | undefined;
  readonly args: readonly string[];
}

const MACOS_CHROME_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];

/** Resolve the executable path + sanitized args for chromium.launch(). */
export async function chromiumLaunchOptions(): Promise<ChromiumLaunchOptions> {
  const envPath = process.env['PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH'];
  if (envPath !== undefined && envPath.trim() !== '') {
    return { executablePath: envPath.trim(), args: [] };
  }
  if (process.platform === 'linux') {
    prepareSharedLibraries();
    const executablePath = await chromiumPackage.executablePath();
    const args = chromiumPackage.args.filter((arg) => !FORBIDDEN_ARGS.has(arg));
    return { executablePath, args };
  }
  if (process.platform === 'darwin') {
    const installed = MACOS_CHROME_CANDIDATES.find((candidate) => existsSync(candidate));
    return { executablePath: installed, args: [] };
  }
  return { executablePath: undefined, args: [] };
}
