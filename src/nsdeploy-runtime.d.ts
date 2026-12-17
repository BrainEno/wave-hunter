declare module '*runtime/index.js' {
  import type { NsdeployRuntime } from './agent/runtimeContract';

  export function boot(
    root: HTMLElement,
    options?: { readonly originUrl?: string; readonly sandboxWorkerUrl?: string },
  ): Promise<NsdeployRuntime>;
}
