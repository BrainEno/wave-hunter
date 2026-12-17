import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import { validateJsonSchema } from './jsonSchema';
import { SITE_ACTIONS } from '../agent/siteActions';

/**
 * JSON Schema validation tests.
 *
 * The structural validator (`validateJsonSchema`) is the runtime gate; Ajv is
 * used here as a real JSON Schema validator to confirm the generated schemas
 * compile against the official JSON Schema meta-schema. Validating only that
 * our own TypeScript types accept a schema would not be sufficient.
 */

describe('validateJsonSchema (structural)', () => {
  it('accepts a standard object schema with a string enum', () => {
    const result = validateJsonSchema({
      type: 'object',
      required: ['search'],
      properties: {
        search: { type: 'string' },
        genre: { type: 'string', enum: ['all', 'fiction'] },
      },
    });
    expect(result.ok).toBe(true);
  });

  it('rejects the non-standard type: "enum"', () => {
    const result = validateJsonSchema({
      type: 'enum',
      enum: ['all', 'fiction'],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors[0]?.message).toContain('not a JSON Schema type');
    }
  });

  it('rejects an unknown type value', () => {
    const result = validateJsonSchema({ type: 'booleans' });
    expect(result.ok).toBe(false);
  });

  it('rejects an empty enum array', () => {
    const result = validateJsonSchema({ type: 'string', enum: [] });
    expect(result.ok).toBe(false);
  });

  it('rejects a malformed required array', () => {
    const result = validateJsonSchema({
      type: 'object',
      required: [1, 2],
    });
    expect(result.ok).toBe(false);
  });

  it('rejects a malformed properties object', () => {
    const result = validateJsonSchema({
      type: 'object',
      properties: 'not-an-object',
    });
    expect(result.ok).toBe(false);
  });

  it('rejects a non-object schema node', () => {
    expect(validateJsonSchema('nope').ok).toBe(false);
    expect(validateJsonSchema(42).ok).toBe(false);
  });

  it('recurses into nested object properties', () => {
    const result = validateJsonSchema({
      type: 'object',
      properties: {
        nested: { type: 'object', properties: { bad: { type: 'enum' } } },
      },
    });
    expect(result.ok).toBe(false);
  });
});

describe('Ajv meta-schema validation of generated site-action schemas', () => {
  // Ajv with the default draft-07 meta-schema. The generated schemas use
  // draft-07-compatible keywords only.
  const ajv = new Ajv({ allErrors: true, strict: true });

  it('every registered site action has an input schema that compiles as real JSON Schema', () => {
    for (const action of SITE_ACTIONS) {
      // Ajv.compile throws synchronously on an invalid schema.
      expect(() => ajv.compile(action.inputSchema as object)).not.toThrow();
    }
  });

  it('a generated enum schema is valid JSON Schema and validates values', () => {
    const searchAction = SITE_ACTIONS.find((a) => a.name === 'search_opportunities');
    expect(searchAction).toBeDefined();
    const validate = ajv.compile(searchAction!.inputSchema as object);
    expect(validate({ search: 'x' })).toBe(true);
    expect(validate({ search: 'x', genre: 'fiction' })).toBe(true);
    expect(validate({ search: 'x', genre: 'not-a-genre' })).toBe(false);
    expect(validate({} as object)).toBe(false);
  });
});
