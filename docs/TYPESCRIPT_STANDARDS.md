# TypeScript Standards

These standards apply to WaveHunter-owned application and domain code only.

## Required baseline

- TypeScript strict must be true.
- Enable noUncheckedIndexedAccess.
- Do not use any in application code; use unknown and validate/narrow it at boundaries.
- Validate untrusted JSON, URL parameters, browser storage, MCP arguments, and peer data at runtime.
- Keep public domain functions typed and deterministic where possible.

## Additional strict options

Keep existing options enabled by default: exactOptionalPropertyTypes, noImplicitOverride, noFallthroughCasesInSwitch, noPropertyAccessFromIndexSignature, useUnknownInCatchVariables, and forceConsistentCasingInFileNames.

Do not disable them speculatively. If a real upstream integration creates disproportionate friction, document the exact failing case and use the narrowest justified exception. Do not relax strict or introduce any as a workaround.

## Third-party runtime boundary

The official nsDeploy browser runtime is upstream JavaScript. Keep it unmodified and exclude its runtime assets from WaveHunter TypeScript project references and application ESLint scopes. Do not rewrite third-party code to satisfy local TypeScript rules. Preserve upstream license/notices if runtime files are copied.

## Validation

Use a runtime schema library at system boundaries. Zod is the preferred candidate; confirm JSON Schema export compatibility before selecting a version. Run typecheck, lint, tests, and build for WaveHunter-owned code. Do not build a large CI matrix before the application exists.
