import Ajv from 'ajv';
import { describe, expect, it } from 'vitest';
import { validateJsonSchema } from '../domain/jsonSchema';
import { searchOpportunitiesAction, getOpportunityAction } from './siteActions';
import { validateAgentNetworkDefinition } from './agentNetwork';

const ajv = new Ajv({ allErrors: true, strict: true });

describe('standard JSON Schema declarations', () => {
  it('emits a schema accepted by a real JSON Schema validator and enforcing enums', () => {
    const schema = searchOpportunitiesAction.inputSchema;
    const validate = ajv.compile(schema);
    expect(validate({ search: 'poetry', genre: 'poetry', deadline: 'unknown' })).toBe(true);
    expect(validate({ search: '', genre: 'romance' })).toBe(false);
    expect(validate({ search: '', unexpected: true })).toBe(false);
    expect(schema).not.toHaveProperty('type', 'enum');
  });

  it('compiles the get-by-id input schema with Ajv', () => {
    const validate = ajv.compile(getOpportunityAction.inputSchema);
    expect(validate({ id: 'opportunity-1' })).toBe(true);
    expect(validate({})).toBe(false);
    expect(validate({ id: 'opportunity-1', extra: true })).toBe(false);
  });

  it('rejects the previous non-standard type enum form', () => {
    const result = validateJsonSchema({ type: 'enum', enum: ['fiction', 'poetry'] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]?.message).toContain('not a JSON Schema type');
  });

  it('rejects missing array items and undeclared required properties', () => {
    expect(validateJsonSchema({ type: 'array' }).ok).toBe(false);
    expect(validateJsonSchema({ type: 'object', properties: {}, required: ['missing'] }).ok).toBe(
      false,
    );
  });

  it('rejects malformed tool parameter schemas in agent networks', () => {
    const raw: unknown = {
      metadata: { description: 'test' },
      llm_config: { model_name: 'test-model' },
      max_steps: 2,
      tools: [
        {
          name: 'front',
          function: {
            parameters: { type: 'object', properties: { x: { type: 'enum', enum: ['a'] } } },
          },
        },
      ],
    };
    const result = validateAgentNetworkDefinition(raw, 'front');
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.errors.some((error) => error.path.includes('parameters'))).toBe(true);
  });
});
