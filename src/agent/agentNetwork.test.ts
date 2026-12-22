import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateAgentManifest, validateAgentNetworkDefinition } from './agentNetwork';

function readJson(relativePath: string): unknown {
  const url = new URL(`../../public/${relativePath}`, import.meta.url);
  return JSON.parse(readFileSync(url, 'utf8')) as unknown;
}

describe('published agent manifest', () => {
  it('validates the static public agent-manifest.json', () => {
    const manifest = readJson('agent-manifest.json');
    const result = validateAgentManifest(manifest);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.brand).toBe('WaveHunter Opportunity Discovery');
    expect(result.value.networks[0]?.name).toBe('wave_hunter');
    expect(result.value.networks[0]?.front_man).toBe('wave_hunter_assistant');
    expect(result.value.actions?.agentTools).toEqual([
      'search_opportunities',
      'get_opportunity',
      'check_eligibility',
      'plan_submission_schedule',
    ]);
  });

  it('rejects a manifest with duplicate network names', () => {
    const manifest = readJson('agent-manifest.json');
    const clone = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
    const networks = clone['networks'] as unknown[];
    networks.push({ ...(networks[0] as object) });
    const result = validateAgentManifest(clone);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.message.includes('Duplicate'))).toBe(true);
    }
  });

  it('rejects a manifest with no networks', () => {
    const manifest = readJson('agent-manifest.json');
    const clone = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
    delete clone['networks'];
    expect(validateAgentManifest(clone).ok).toBe(false);
  });

  it('rejects malformed optional structures and unsupported protocol identifiers', () => {
    const manifest = readJson('agent-manifest.json');
    const clone = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
    clone['deployment'] = { mode: 'static', browser_mock: 'false' };
    const result = validateAgentManifest(clone);
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.errors.some((error) => error.path === 'deployment.browser_mock')).toBe(true);

    const badProtocol = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
    const linking = badProtocol['linking'];
    expect(typeof linking).toBe('object');
    if (typeof linking === 'object' && linking !== null)
      Reflect.set(linking, 'protocol', 'unknown/v9');
    expect(validateAgentManifest(badProtocol).ok).toBe(false);
  });

  it('rejects an unsafe network reference', () => {
    const manifest = readJson('agent-manifest.json');
    const clone = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
    const networks = clone['networks'];
    if (Array.isArray(networks) && typeof networks[0] === 'object' && networks[0] !== null)
      Reflect.set(networks[0], 'hocon', '../outside.json');
    const result = validateAgentManifest(clone);
    expect(result.ok).toBe(false);
  });
});

describe('published agent network definition', () => {
  it('validates the static public wave_hunter.network.json against its front agent', () => {
    const network = readJson('wave_hunter.network.json');
    const result = validateAgentNetworkDefinition(network, 'wave_hunter_assistant');
    expect(result.ok, result.ok ? '' : JSON.stringify(result.errors)).toBe(true);
    if (!result.ok) return;
    expect(result.value.llm_config.model_name).toBe('alibaba/qwen3.8-flash');
    expect(result.value.tools.some((t) => t.name === 'wave_hunter_assistant')).toBe(true);
    expect(result.value.tools.some((t) => t.name === 'publisher_evidence_normalizer')).toBe(true);
    const assistant = result.value.tools.find((t) => t.name === 'wave_hunter_assistant');
    expect(assistant?.tools).toContain('publisher_evidence_normalizer');
    expect(result.value.link_slots?.['fictional_publisher']?.callers).toEqual([
      'wave_hunter_assistant',
    ]);
    expect(result.value.link_slots?.['briarwood_speculative']?.callers).toEqual([
      'wave_hunter_assistant',
    ]);
    expect(result.value.link_slots?.['copper_harbor_poetry']?.callers).toEqual([
      'wave_hunter_assistant',
    ]);
    expect(result.value.tools.filter((tool) => tool.function !== undefined)).toHaveLength(2);
  });

  it('rejects a network whose front agent is missing from the tools list', () => {
    const network = readJson('wave_hunter.network.json');
    const result = validateAgentNetworkDefinition(network, 'nonexistent_agent');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.message.includes('nonexistent_agent'))).toBe(true);
    }
  });

  it('rejects a network with invalid max_steps', () => {
    const network = readJson('wave_hunter.network.json');
    const clone = JSON.parse(JSON.stringify(network)) as Record<string, unknown>;
    clone['max_steps'] = 0;
    expect(validateAgentNetworkDefinition(clone, 'wave_hunter_assistant').ok).toBe(false);
  });

  it('rejects unresolved local tool references', () => {
    const network = readJson('wave_hunter.network.json');
    const clone = JSON.parse(JSON.stringify(network)) as Record<string, unknown>;
    const tools = clone['tools'];
    if (Array.isArray(tools)) tools.push({ name: 'helper', tools: ['missing_agent'] });
    const result = validateAgentNetworkDefinition(clone, 'wave_hunter_assistant');
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.errors.some((error) => error.message.includes('Tool reference'))).toBe(true);
  });

  it('rejects a link slot with an undeclared caller', () => {
    const network = readJson('wave_hunter.network.json');
    const clone = JSON.parse(JSON.stringify(network)) as Record<string, unknown>;
    const linkSlots = clone['link_slots'] as Record<string, { callers: string[] }>;
    linkSlots['fictional_publisher']!.callers = ['not_a_tool'];
    const result = validateAgentNetworkDefinition(clone, 'wave_hunter_assistant');
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.errors.some((error) => error.message.includes('Unknown caller tool'))).toBe(
        true,
      );
  });

  it('rejects a link label that is not a non-empty string', () => {
    const network = readJson('wave_hunter.network.json');
    const clone = JSON.parse(JSON.stringify(network)) as Record<string, unknown>;
    clone['link_labels'] = { fictional_publisher: 123 };
    const result = validateAgentNetworkDefinition(clone, 'wave_hunter_assistant');
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.errors.some((error) => error.path === 'link_labels.fictional_publisher')).toBe(
        true,
      );
  });

  it('rejects an unregistered toolbox binding', () => {
    const raw = {
      metadata: { description: 'test' },
      llm_config: { model_name: 'test' },
      max_steps: 1,
      tools: [{ name: 'front', toolbox: 'not_registered' }],
    };
    const result = validateAgentNetworkDefinition(raw, 'front');
    expect(result.ok).toBe(false);
    if (!result.ok)
      expect(result.errors.some((error) => error.message.includes('Toolbox reference'))).toBe(true);
  });
});

describe('agent manifest — optional structure enforcement', () => {
  it('rejects a malformed tags array (no silent drop)', () => {
    const manifest = readJson('agent-manifest.json');
    const clone = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
    const networks = clone['networks'] as Record<string, unknown>[];
    networks[0] = { ...networks[0], tags: ['valid', 123] };
    const result = validateAgentManifest(clone);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path.includes('tags'))).toBe(true);
    }
  });

  it('rejects a malformed agentTools array (no silent drop)', () => {
    const manifest = readJson('agent-manifest.json');
    const clone = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
    const actions = clone['actions'] as Record<string, unknown>;
    actions['agentTools'] = [null];
    const result = validateAgentManifest(clone);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path.includes('agentTools'))).toBe(true);
    }
  });

  it('rejects an unsupported protocol in the agent_mcp block', () => {
    const manifest = readJson('agent-manifest.json');
    const clone = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
    const agentMcp = clone['agent_mcp'] as Record<string, unknown>;
    agentMcp['protocol'] = 'some-unsupported-protocol/v2';
    const result = validateAgentManifest(clone);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path.includes('protocol'))).toBe(true);
    }
  });

  it('rejects a malformed peer_policy block', () => {
    const manifest = readJson('agent-manifest.json');
    const clone = JSON.parse(JSON.stringify(manifest)) as Record<string, unknown>;
    clone['peer_policy'] = 'not-an-object';
    expect(validateAgentManifest(clone).ok).toBe(false);
  });

  it('accepts the documented supported protocols in the published manifest', () => {
    const manifest = readJson('agent-manifest.json');
    const result = validateAgentManifest(manifest);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.agent_mcp?.protocol).toBe('nsdeploy-agent-mcp/v1');
      expect(result.value.linking?.protocol).toBe('nsdeploy-link/v1');
    }
  });
});

describe('agent network definition — tool reference and parameter enforcement', () => {
  it('rejects a tool reference that names a non-existent tool', () => {
    const network = readJson('wave_hunter.network.json');
    const clone = JSON.parse(JSON.stringify(network)) as Record<string, unknown>;
    const tools = clone['tools'] as Record<string, unknown>[];
    const assistant = tools.find((t) => t['name'] === 'wave_hunter_assistant');
    assistant!['tools'] = ['fictional_publisher', 'does_not_exist'];
    const result = validateAgentNetworkDefinition(clone, 'wave_hunter_assistant');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.message.includes('does_not_exist'))).toBe(true);
    }
  });

  it('rejects a toolbox reference that names a non-existent tool', () => {
    const network = readJson('wave_hunter.network.json');
    const clone = JSON.parse(JSON.stringify(network)) as Record<string, unknown>;
    const tools = clone['tools'] as Record<string, unknown>[];
    tools.push({ name: 'helper', toolbox: 'nonexistent_tool' });
    const result = validateAgentNetworkDefinition(clone, 'wave_hunter_assistant');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.message.includes('nonexistent_tool'))).toBe(true);
    }
  });

  it('rejects a tool parameter schema that is not valid JSON Schema', () => {
    const network = readJson('wave_hunter.network.json');
    const clone = JSON.parse(JSON.stringify(network)) as Record<string, unknown>;
    const tools = clone['tools'] as Record<string, unknown>[];
    const assistant = tools.find((t) => t['name'] === 'wave_hunter_assistant');
    assistant!['function'] = {
      description: 'desc',
      parameters: { type: 'enum', enum: ['a'] },
    };
    const result = validateAgentNetworkDefinition(clone, 'wave_hunter_assistant');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.path.includes('parameters'))).toBe(true);
    }
  });

  it('rejects duplicate tool names', () => {
    const network = readJson('wave_hunter.network.json');
    const clone = JSON.parse(JSON.stringify(network)) as Record<string, unknown>;
    const tools = clone['tools'] as Record<string, unknown>[];
    tools.push({ name: 'wave_hunter_assistant', toolbox: 'wave_hunter_assistant' });
    const result = validateAgentNetworkDefinition(clone, 'wave_hunter_assistant');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.some((e) => e.message.includes('Duplicate tool name'))).toBe(true);
    }
  });

  it('accepts a valid tool parameter schema that is real JSON Schema', () => {
    const network = readJson('wave_hunter.network.json');
    const result = validateAgentNetworkDefinition(network, 'wave_hunter_assistant');
    expect(result.ok).toBe(true);
    if (result.ok) {
      const assistant = result.value.tools.find((t) => t.name === 'wave_hunter_assistant');
      expect(assistant?.function?.parameters).toBeDefined();
    }
  });
});
