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
    expect(result.value.actions?.agentTools).toContain('search_opportunities');
    expect(result.value.actions?.agentTools).toContain('get_opportunity');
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
});

describe('published agent network definition', () => {
  it('validates the static public wave_hunter.network.json against its front agent', () => {
    const network = readJson('wave_hunter.network.json');
    const result = validateAgentNetworkDefinition(network, 'wave_hunter_assistant');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.llm_config.model_name).toBe('alibaba/qwen3.8-flash');
    expect(result.value.tools.some((t) => t.name === 'wave_hunter_assistant')).toBe(true);
    expect(result.value.tools.some((t) => t.toolbox === 'website_search_opportunities')).toBe(true);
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
});
