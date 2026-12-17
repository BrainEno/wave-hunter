/**
 * Standard JSON Schema declarations for site-action inputs and agent tool
 * parameters.
 *
 * `enum` is a JSON Schema *keyword* that constrains the values of a schema
 * (for example `{ type: 'string', enum: ['all', 'fiction'] }`); it is not a
 * schema `type`. The previous revision of this module used the non-standard
 * `type: 'enum'`, which no JSON Schema validator accepts. This module models
 * only standard JSON Schema keywords and validates them strictly, so that
 * malformed schemas (including the old `type: 'enum'` shape) are rejected
 * before any runtime would try to load them.
 *
 * The validator below enforces a documented strict subset of JSON Schema:
 * - `type` is required and must be one of the standard instance types.
 * - `object` schemas may declare `properties`, `required` (a subset of the
 *   declared properties), and `additionalProperties` (boolean or schema).
 * - `array` schemas must declare `items`.
 * - `enum` must be a non-empty array; for `string` schemas its values must
 *   be strings.
 * - `description` is the only permitted annotation keyword.
 * Any other keyword or shape is rejected. This subset is sufficient for
 * site-action inputs and Neuro SAN tool parameters; the official browser
 * runtime remains the authority for the full JSON Schema dialect.
 */

import type { ValidationResult } from './validation';
import { failure, isRecord, success, type ValidationError } from './validation';

/** Standard JSON Schema instance types (draft 2020-12). */
export type JsonSchemaType =
  'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null';

/** A standard JSON Schema declaration (strict subset, see module doc). */
export type JsonSchema =
  | {
      readonly type: 'object';
      readonly properties?: Readonly<Record<string, JsonSchema>>;
      readonly required?: readonly string[];
      readonly additionalProperties?: boolean | JsonSchema;
      readonly description?: string;
    }
  | {
      readonly type: 'array';
      readonly items: JsonSchema;
      readonly description?: string;
    }
  | {
      readonly type: 'string';
      readonly enum?: readonly string[];
      readonly description?: string;
    }
  | { readonly type: 'number'; readonly description?: string }
  | { readonly type: 'integer'; readonly description?: string }
  | { readonly type: 'boolean'; readonly description?: string }
  | { readonly type: 'null'; readonly description?: string };

const SCHEMA_TYPES: readonly JsonSchemaType[] = [
  'object',
  'array',
  'string',
  'number',
  'integer',
  'boolean',
  'null',
];

const ALLOWED_KEYWORDS: ReadonlySet<string> = new Set([
  'type',
  'properties',
  'required',
  'additionalProperties',
  'items',
  'enum',
  'description',
]);

function describe(value: unknown): string {
  if (value === undefined) return 'undefined (missing)';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  return typeof value;
}

/**
 * Validate an untrusted value as a standard JSON Schema declaration.
 * Returns the narrowed schema on success; collects path-scoped errors
 * otherwise. In particular, the non-standard `type: 'enum'` shape is
 * rejected with an explicit message.
 */
export function validateJsonSchema(input: unknown): ValidationResult<JsonSchema> {
  const errors: ValidationError[] = [];
  const schema = parseSchema(input, '$', errors);
  if (schema === undefined || errors.length > 0) {
    return failure<JsonSchema>(errors);
  }
  return success(schema);
}

function parseSchema(
  input: unknown,
  path: string,
  errors: ValidationError[],
): JsonSchema | undefined {
  if (!isRecord(input)) {
    errors.push({
      path,
      message: `Expected a JSON Schema object but received ${describe(input)}.`,
    });
    return undefined;
  }
  for (const key of Object.keys(input)) {
    if (!ALLOWED_KEYWORDS.has(key)) {
      errors.push({ path: `${path}.${key}`, message: `Unsupported JSON Schema keyword: ${key}.` });
    }
  }
  const typeValue = input['type'];
  if (typeof typeValue !== 'string') {
    errors.push({
      path: `${path}.type`,
      message: `Expected a schema type but received ${describe(typeValue)}.`,
    });
    return undefined;
  }
  if (typeValue === 'enum') {
    errors.push({
      path: `${path}.type`,
      message: '"enum" is not a JSON Schema type; use { type: "string", enum: [...] } instead.',
    });
    return undefined;
  }
  const type = SCHEMA_TYPES.find((candidate) => candidate === typeValue);
  if (type === undefined) {
    errors.push({
      path: `${path}.type`,
      message: `Expected one of [${SCHEMA_TYPES.join(', ')}] but received ${JSON.stringify(typeValue)}.`,
    });
    return undefined;
  }

  const description = input['description'];
  if (description !== undefined && typeof description !== 'string') {
    errors.push({
      path: `${path}.description`,
      message: `Expected a string but received ${describe(description)}.`,
    });
    return undefined;
  }
  const descriptionField = typeof description === 'string' ? { description } : {};

  switch (type) {
    case 'object':
      return parseObjectSchema(input, path, errors, descriptionField);
    case 'array': {
      const items = input['items'];
      if (items === undefined) {
        errors.push({ path: `${path}.items`, message: 'Array schemas must declare "items".' });
        return undefined;
      }
      const parsedItems = parseSchema(items, `${path}.items`, errors);
      if (parsedItems === undefined) return undefined;
      return { type: 'array', items: parsedItems, ...descriptionField };
    }
    case 'string': {
      const enumValue = input['enum'];
      if (enumValue === undefined) {
        return { type: 'string', ...descriptionField };
      }
      if (!Array.isArray(enumValue) || enumValue.length === 0) {
        errors.push({
          path: `${path}.enum`,
          message: 'Expected a non-empty array of string values.',
        });
        return undefined;
      }
      const values: string[] = [];
      for (let i = 0; i < enumValue.length; i += 1) {
        const item: unknown = enumValue[i];
        if (typeof item !== 'string') {
          errors.push({
            path: `${path}.enum[${i}]`,
            message: `Expected a string but received ${describe(item)}.`,
          });
          return undefined;
        }
        values.push(item);
      }
      return { type: 'string', enum: values, ...descriptionField };
    }
    case 'number':
      return { type: 'number', ...descriptionField };
    case 'integer':
      return { type: 'integer', ...descriptionField };
    case 'boolean':
      return { type: 'boolean', ...descriptionField };
    case 'null':
      return { type: 'null', ...descriptionField };
  }
}

function parseObjectSchema(
  input: Record<string, unknown>,
  path: string,
  errors: ValidationError[],
  descriptionField: { readonly description?: string },
): JsonSchema | undefined {
  const propertiesValue = input['properties'];
  const properties: Record<string, JsonSchema> = {};
  if (propertiesValue !== undefined) {
    if (!isRecord(propertiesValue)) {
      errors.push({
        path: `${path}.properties`,
        message: `Expected an object but received ${describe(propertiesValue)}.`,
      });
      return undefined;
    }
    for (const key of Object.keys(propertiesValue)) {
      const parsed = parseSchema(propertiesValue[key], `${path}.properties.${key}`, errors);
      if (parsed === undefined) return undefined;
      properties[key] = parsed;
    }
  }

  const requiredValue = input['required'];
  let required: string[] | undefined;
  if (requiredValue !== undefined) {
    if (!Array.isArray(requiredValue)) {
      errors.push({
        path: `${path}.required`,
        message: `Expected an array of strings but received ${describe(requiredValue)}.`,
      });
      return undefined;
    }
    required = [];
    for (let i = 0; i < requiredValue.length; i += 1) {
      const item: unknown = requiredValue[i];
      if (typeof item !== 'string') {
        errors.push({
          path: `${path}.required[${i}]`,
          message: `Expected a string but received ${describe(item)}.`,
        });
        return undefined;
      }
      if (!(item in properties)) {
        errors.push({
          path: `${path}.required[${i}]`,
          message: `Required property ${JSON.stringify(item)} is not declared in "properties".`,
        });
        return undefined;
      }
      required.push(item);
    }
  }

  const additionalValue = input['additionalProperties'];
  let additionalProperties: boolean | JsonSchema | undefined;
  if (additionalValue !== undefined) {
    if (typeof additionalValue === 'boolean') {
      additionalProperties = additionalValue;
    } else {
      const parsed = parseSchema(additionalValue, `${path}.additionalProperties`, errors);
      if (parsed === undefined) return undefined;
      additionalProperties = parsed;
    }
  }

  return {
    type: 'object',
    ...(Object.keys(properties).length > 0 ? { properties } : {}),
    ...(required !== undefined ? { required } : {}),
    ...(additionalProperties !== undefined ? { additionalProperties } : {}),
    ...descriptionField,
  };
}
