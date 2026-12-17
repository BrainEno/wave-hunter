# Open Agentic Web Interoperability

## Goal

Make WaveHunter discoverable and usable by independent agents through an openly documented, machine-readable interface. Interoperability is a product requirement, not a marketing label.

## Implementation checklist

The concrete competition or ecosystem specification must be checked against its current official version before implementation. Do not assume that a similarly named manifest or endpoint is conformant.

- Publish a public Agent Network description at the exact location and schema required by the target specification.
- Provide a browser-accessible runtime and interaction surface if required.
- Document callable operations, input/output schemas, authentication, errors, and rate limits.
- Include at least one end-to-end example where an external agent calls WaveHunter.
- Demonstrate source-grounded results and a user-authorized workflow.
- Add contract tests for the published network description and callable operations.
- Keep the public demo free of real private manuscripts and credentials.

## API design

- Stable operation names and versioned contracts.
- JSON schemas for inputs and outputs.
- Explicit authorization scopes.
- Pagination and bounded result sizes.
- Machine-readable errors.
- Provenance and freshness fields in opportunity responses.
- Idempotency for safe write operations.
- No silent execution of consequential actions.

## Example conceptual operations

These names are illustrative and are not a final public contract:

- `search_opportunities`
- `get_opportunity`
- `check_eligibility`
- `analyze_work_metadata`
- `match_work_to_opportunities`
- `prepare_submission_package`
- `create_submission_draft`
- `request_submission_confirmation`

## Conformance discipline

Before claiming compatibility, pin the specification version, implement its required schema and runtime behavior, and run conformance checks. Document unsupported features honestly. A demo that merely describes agent interaction is not equivalent to a working interoperable service.
