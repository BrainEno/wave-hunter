/**
 * Boot the official nsDeploy browser runtime (vendored verbatim under
 * `public/runtime/`, Apache-2.0) into a WaveHunter-owned container.
 *
 * The runtime is loaded by URL (a static asset), NOT imported as a TS module,
 * so the vendored third-party runtime stays entirely out of the strict-TS and
 * lint pipeline. This module is the ONLY WaveHunter-owned bridge to it.
 *
 * The runtime mounts its own agent chat UI into the target element. We provide
 * the container, the origin URL, and the sandbox worker URL; the runtime does
 * the rest (router selection, action loading, peer consent, traces).
 */

/** Shape returned by the vendored runtime's `boot()` (see runtime/index.js). */
export interface NsRuntimeBootResult {
  engine: unknown;
  trace: unknown;
  actions: {
    register: (definition: unknown) => unknown;
    refreshHostForms: () => void;
  };
}

/** Optional customize hook the runtime calls after mount. */
export interface NsCustomizeArgs {
  root: HTMLElement;
  runtime: NsRuntimeBootResult;
}

export interface BootRuntimeOptions {
  /** Element id the runtime mounts into. */
  elementId: string;
  /**
   * Optional customize hook (mirrors the runtime's `site.js` `customize()`).
   * Runs after the runtime has mounted, with the runtime handle.
   */
  customize?: (args: NsCustomizeArgs) => void | Promise<void>;
}

/**
 * Resolve the runtime base URL. In dev and in the built static bundle the
 * runtime is served from `/runtime/` (copied verbatim from `public/runtime/`).
 * We derive it from the current document base so it works on any deployed
 * subpath too.
 */
function runtimeBaseUrl(): string {
  const base = document.baseURI.replace(/\/$/, '');
  // document.baseURI may include a subpath; runtime sits next to the app shell.
  return `${base}/runtime`;
}

/**
 * Boot the runtime into the named element. Resolves once the runtime has
 * mounted its UI and the manifest has loaded.
 */
export async function bootRuntime(opts: BootRuntimeOptions): Promise<NsRuntimeBootResult> {
  const element = document.getElementById(opts.elementId);
  if (!element) {
    throw new Error(`bootRuntime: element #${opts.elementId} not found`);
  }

  const base = runtimeBaseUrl();
  // Dynamic import by URL keeps the vendored runtime out of the TS bundle.
  const moduleUrl = `${base}/index.js`;
  const runtimeModule = /** @type {any} */ await import(/* @vite-ignore */ moduleUrl);
  if (typeof runtimeModule.boot !== 'function') {
    throw new Error('bootRuntime: vendored runtime did not export a `boot` function');
  }

  const originUrl = document.baseURI;
  const sandboxWorkerUrl = `${base}/sandbox-worker.js`;

  const result = (await runtimeModule.boot(`#${opts.elementId}`, {
    originUrl,
    sandboxWorkerUrl,
  })) as NsRuntimeBootResult;

  if (opts.customize) {
    await opts.customize({ root: element, runtime: result });
  }
  return result;
}
