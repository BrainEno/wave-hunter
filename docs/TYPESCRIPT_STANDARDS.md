# TypeScript Standards

These standards are mandatory for all application code.

## Compiler baseline

Use TypeScript with the strictest practical compiler settings. At minimum, enable:

```json
{
  "compilerOptions": {
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "noPropertyAccessFromIndexSignature": true,
    "useUnknownInCatchVariables": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true
  }
}
```

The project may add stricter options as appropriate. It must not disable or weaken the required options to silence errors.

## Type safety

- Do not use `any` in application code. Prefer `unknown` and narrow it with runtime checks.
- Do not use non-null assertions (`!`) to bypass nullability.
- Avoid type assertions (`as`) unless crossing a validated external boundary; document the invariant.
- Use discriminated unions for state machines and result types.
- Make switch statements exhaustive, using a `never` check where appropriate.
- Give exported functions and public interfaces intentional, explicit types.
- Model absence explicitly; respect `exactOptionalPropertyTypes`.
- Treat array and record lookups as potentially absent; respect `noUncheckedIndexedAccess`.

## Runtime validation

TypeScript is not runtime validation. Validate all untrusted inputs, including:

- URL parameters and browser storage.
- User-provided form values.
- API requests and responses.
- External publisher pages and imported opportunity records.
- Agent tool arguments and peer-network responses.

Use schema validation at system boundaries. Keep validation schemas close to the corresponding domain contracts and produce actionable validation errors without exposing private data.

## Error handling

- Treat caught values as `unknown`.
- Normalize errors at application boundaries.
- Do not silently swallow errors.
- Do not leak credentials, private manuscript text, or personal submission data in logs.

## Quality gates

Every application package must provide scripts for the applicable checks:

- `typecheck` — TypeScript compiler with no emit.
- `lint` — static analysis.
- `test` — automated tests.
- `build` — production build.

CI must run all applicable gates. A green test suite does not replace a successful type-check or build.

## Exceptions

Any exception to these standards must be narrowly scoped, justified in code, and approved in review. Do not change shared compiler settings without an Issue that explicitly owns the configuration.
