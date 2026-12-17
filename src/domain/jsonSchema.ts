/**
 * A minimal, standards-compliant subset of JSON Schema (draft-07-style
 * keywords) used for site-action input declarations and tool parameter
 * schemas.
 *
 * The previous definition used a non-standard `type: 'enum'` member, which is
 * not a valid JSON Schema type. Enumeration is expressed the standard way: a
 * `type: 'string'` schema that also carries an `enum` keyword. This file
 * centralizes the type so every schema we generate is structurally valid JSON
 * Schema, and provides a runtime structural validator so malformed schemas are
 * rejected before use.
 *
 * A real JSON Schema validator (Ajv, dev-only) is used in tests to confirm the
 * generated schemas compile against the JSON Schema meta-schema; this module's
 * `validateJsonSchema` is the dependency-free structural gate used at runtime.
 */

/** A JSON Schema node. `enum` may appear alongside any `type`. */
export type JsonSchema =
  | {
      readonly type: 'object';
      readonly properties?: Readonly<Record<string, JsonSchema>>;
      readonly required?: readonly string[];
      readonly additionalProperties?: boolean | JsonSchema;
    }
  | { readonly type: 'array'; readonly items?: JsonSchema }
  | {
      readonly type: 'string';
      readonly enum?: readonly string[];
      readonly description?: string;
    }
  | { readonly type: 'number'; readonly description?: string }
  | { readonly type: 'integer'; readonly description?: string }
  | { readonly type: 'boolean'; readonly description?: string }
  | { readonly type: 'null' }
  | { readonly type?: undefined; readonly enum: readonly (string | number | boolean | null)[] };

/** A single structural validation failure for a JSON Schema. */
export interface JsonSchemaError {
  readonly path: string;
  readonly message: string;
}

/** Outcome of a JSON Schema structural validation. */
export type JsonSchemaResult =
  | { readonly ok: true; readonly value: JsonSchema }
  | { readonly ok: false; readonly errors: readonly JsonSchemaError[] };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function describe(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  return typeof value;
}

function fail(path: string, message: string, sink: JsonSchemaError[]): void {
  sink.push({ path, message });
}

const VALID_TYPES = ['object', 'array', 'string', 'number', 'integer', 'boolean', 'null'] as const;

function isValidType(type: unknown): type is (typeof VALID_TYPES)[number] {
  return typeof type === 'string' && (VALID_TYPES as readonly string[]).includes(type);
}

/**
 * Validate that an unknown value is a structurally valid JSON Schema.
 *
 * This enforces the standard keyword structure (no `type: 'enum'`, valid
 * `type` values, well-formed `properties`/`required`/`items`/`additionalProperties`)
 * and rejects malformed schemas rather than silently accepting them. It does
 * not re-implement the full JSON Schema meta-schema; tests use Ajv to confirm
 * the generated schemas compile against the official meta-schema.
 */
export function validateJsonSchema(input: unknown): JsonSchemaResult {
  const errors: JsonSchemaError[] = [];
  validateNode(input, 'schema', errors);
  if (errors.length > 0) {
    return { ok: false, errors };
  }
  return { ok: true, value: input as JsonSchema };
}

/** Recursively validate one schema node, pushing all errors into `sink`. */
function validateNode(input: unknown, path: string, sink: JsonSchemaError[]): void {
  if (!isRecord(input)) {
    fail(path, `Expected a JSON Schema object but received ${describe(input)}.`, sink);
    return;
  }
  const type = input['type'];
  const enumVal = input['enum'];

  if (type !== undefined && !isValidType(type)) {
    fail(
      path,
      `Expected a valid JSON Schema "type" (one of ${VALID_TYPES.join(', ')}) but received ${describe(
        type,
      )}. The non-standard type "enum" is not allowed; use "type": "string" with an "enum" keyword.`,
      sink,
    );
  }

  if (enumVal !== undefined) {
    if (!Array.isArray(enumVal) || enumVal.length === 0) {
      fail(path, '"enum" must be a non-empty array.', sink);
    } else if (enumVal.some((v) => typeof v === 'object')) {
      fail(path, '"enum" entries must be primitives (string, number, boolean, or null).', sink);
    }
  }

  if (type === 'object') {
    const properties = input['properties'];
    if (properties !== undefined) {
      if (!isRecord(properties)) {
        fail(`${path}.properties`, 'Expected an object mapping names to schemas.', sink);
      } else {
        for (const [key, sub] of Object.entries(properties)) {
          validateNode(sub, `${path}.properties.${key}`, sink);
        }
      }
    }
    const required = input['required'];
    if (required !== undefined) {
      if (!Array.isArray(required) || required.some((r) => typeof r !== 'string')) {
        fail(`${path}.required`, 'Expected an array of non-empty strings.', sink);
      }
    }
    const additionalProperties = input['additionalProperties'];
    if (additionalProperties !== undefined && typeof additionalProperties !== 'boolean') {
      validateNode(additionalProperties, `${path}.additionalProperties`, sink);
    }
  }

  if (type === 'array') {
    const items = input['items'];
    if (items !== undefined) {
      validateNode(items, `${path}.items`, sink);
    }
  }
}
