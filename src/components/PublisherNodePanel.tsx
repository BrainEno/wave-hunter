/**
 * Static publisher-node generator and contract inspector panel.
 *
 * Lets contributors choose a clearly fictional preset (or paste custom
 * structured `guidelines.json`) and deterministically generate + cross-validate:
 *   - `agent-manifest.json`
 *   - `<networkName>.network.json`
 *   - `guidelines.json`
 *   - optional `links.json`
 *
 * Runs purely in the browser with no external calls.
 */

import { useMemo, useState } from 'react';
import { FICTIONAL_NODE_PRESETS } from '../publisherNode/fixtures';
import {
  generatePublisherNode,
  serializePublisherNode,
  validatePublisherNodeBundle,
  verifyNodeRegeneration,
} from '../publisherNode/generator';

type ArtifactTab = 'agent-manifest.json' | 'network' | 'guidelines.json' | 'links.json';

function downloadJsonFile(fileName: string, content: string): void {
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function PublisherNodePanel(): React.ReactElement {
  const defaultPreset = FICTIONAL_NODE_PRESETS[0];
  const [selectedSlug, setSelectedSlug] = useState(defaultPreset?.config.slug ?? 'lantern-grove');
  const [networkName, setNetworkName] = useState(
    defaultPreset?.config.networkName ?? 'fictional_publisher',
  );
  const [frontAgentName, setFrontAgentName] = useState(
    defaultPreset?.config.frontAgentName ?? 'fictional_publisher_agent',
  );
  const [includeLinks, setIncludeLinks] = useState(true);
  const [rawGuidelinesText, setRawGuidelinesText] = useState(() =>
    JSON.stringify(defaultPreset?.guidelines ?? {}, null, 2),
  );
  const [activeTab, setActiveTab] = useState<ArtifactTab>('agent-manifest.json');

  function applyPreset(slug: string): void {
    const preset = FICTIONAL_NODE_PRESETS.find((item) => item.config.slug === slug);
    if (preset === undefined) return;
    setSelectedSlug(preset.config.slug);
    setNetworkName(preset.config.networkName);
    setFrontAgentName(preset.config.frontAgentName);
    setIncludeLinks(preset.config.includeLinksFile ?? true);
    setRawGuidelinesText(JSON.stringify(preset.guidelines, null, 2));
  }

  const evaluation = useMemo(() => {
    let parsedGuidelines: unknown;
    try {
      parsedGuidelines = JSON.parse(rawGuidelinesText) as unknown;
    } catch {
      return {
        kind: 'parse-error' as const,
        message: 'Guidelines JSON is not valid JSON. Fix syntax errors to regenerate node files.',
      };
    }

    const config = {
      slug: selectedSlug,
      networkName: networkName.trim(),
      frontAgentName: frontAgentName.trim(),
      includeLinksFile: includeLinks,
    };
    const generated = generatePublisherNode(parsedGuidelines, config);
    if (!generated.ok) {
      return {
        kind: 'generation-error' as const,
        errors: generated.errors,
      };
    }

    const validation = validatePublisherNodeBundle({
      manifest: generated.value.manifest,
      network: generated.value.network,
      guidelines: generated.value.guidelines,
      links: generated.value.links,
    });
    const regeneration = verifyNodeRegeneration(generated.value, config);
    const serialized = serializePublisherNode(generated.value);

    return {
      kind: 'ready' as const,
      bundle: generated.value,
      serialized,
      checks: [...validation.checks, regeneration],
      allPassed: validation.ok && regeneration.status === 'pass',
    };
  }, [frontAgentName, includeLinks, networkName, rawGuidelinesText, selectedSlug]);

  const activeFileName = (() => {
    if (evaluation.kind !== 'ready') return 'agent-manifest.json';
    if (activeTab === 'network') return evaluation.bundle.files.networkFile;
    if (activeTab === 'links.json' && evaluation.bundle.files.linksFile === undefined) {
      return 'agent-manifest.json';
    }
    return activeTab;
  })();

  const activeContent =
    evaluation.kind === 'ready' ? (evaluation.serialized[activeFileName] ?? '') : '';

  return (
    <section
      className="panel node-panel"
      aria-labelledby="node-generator-heading"
      data-testid="publisher-node-panel"
    >
      <div className="panel__head">
        <div>
          <h2 id="node-generator-heading">Static Publisher-Node Generator</h2>
          <p className="panel__subtitle">
            Generates Profile 0.2 artifacts (<code>agent-manifest.json</code>, resolved network
            JSON, and optional <code>links.json</code>) from a single validated{' '}
            <code>guidelines.json</code> source.
          </p>
        </div>
        <span className="badge badge--review">Single source of truth</span>
      </div>

      <div className="node-presets">
        {FICTIONAL_NODE_PRESETS.map((preset) => (
          <button
            key={preset.config.slug}
            type="button"
            className={`preset-card ${selectedSlug === preset.config.slug ? 'preset-card--active' : ''}`}
            onClick={() => applyPreset(preset.config.slug)}
            data-testid={`node-preset-${preset.config.slug}`}
          >
            <strong>{preset.config.slug}</strong>
            <span>{preset.summary}</span>
          </button>
        ))}
      </div>

      <div className="form-grid">
        <label className="field">
          <span className="field__label">Network name</span>
          <input
            type="text"
            value={networkName}
            onChange={(event) => setNetworkName(event.currentTarget.value)}
            data-testid="node-network-name"
          />
        </label>

        <label className="field">
          <span className="field__label">Front agent name</span>
          <input
            type="text"
            value={frontAgentName}
            onChange={(event) => setFrontAgentName(event.currentTarget.value)}
            data-testid="node-front-agent"
          />
        </label>

        <label className="checkbox-chip checkbox-chip--inline">
          <input
            type="checkbox"
            checked={includeLinks}
            onChange={(event) => setIncludeLinks(event.currentTarget.checked)}
          />
          <span>Emit companion links.json</span>
        </label>
      </div>

      <details className="node-editor">
        <summary>Inspect or edit source guidelines.json</summary>
        <textarea
          className="word-counter__textarea code-font"
          rows={10}
          value={rawGuidelinesText}
          onChange={(event) => setRawGuidelinesText(event.currentTarget.value)}
          spellCheck={false}
          data-testid="node-guidelines-input"
        />
      </details>

      {evaluation.kind === 'parse-error' && (
        <div className="app__error" role="alert">
          {evaluation.message}
        </div>
      )}

      {evaluation.kind === 'generation-error' && (
        <div className="app__error" role="alert">
          <p>Publisher-node generation rejected invalid input:</p>
          <ul>
            {evaluation.errors.map((error, index) => (
              <li key={`${error.path}-${index}`}>
                <code>{error.path}</code>: {error.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {evaluation.kind === 'ready' && (
        <div className="node-output" data-testid="node-output">
          <div className="node-checks" data-testid="node-checks">
            {evaluation.checks.map((check) => (
              <div
                key={check.id}
                className={`check-item ${check.status === 'pass' ? 'check-item--pass' : 'check-item--fail'}`}
              >
                <span
                  className={check.status === 'pass' ? 'badge badge--open' : 'badge badge--closed'}
                >
                  {check.status}
                </span>
                <div>
                  <strong>{check.label}</strong>
                  <p>{check.detail}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="artifact-tabs" role="tablist" aria-label="Generated node files">
            <button
              type="button"
              role="tab"
              aria-selected={activeFileName === 'agent-manifest.json'}
              className={`tab-btn ${activeFileName === 'agent-manifest.json' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('agent-manifest.json')}
            >
              agent-manifest.json
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeFileName === evaluation.bundle.files.networkFile}
              className={`tab-btn ${activeFileName === evaluation.bundle.files.networkFile ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('network')}
            >
              {evaluation.bundle.files.networkFile}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeFileName === 'guidelines.json'}
              className={`tab-btn ${activeFileName === 'guidelines.json' ? 'tab-btn--active' : ''}`}
              onClick={() => setActiveTab('guidelines.json')}
            >
              guidelines.json
            </button>
            {evaluation.bundle.files.linksFile !== undefined && (
              <button
                type="button"
                role="tab"
                aria-selected={activeFileName === 'links.json'}
                className={`tab-btn ${activeFileName === 'links.json' ? 'tab-btn--active' : ''}`}
                onClick={() => setActiveTab('links.json')}
              >
                links.json
              </button>
            )}
            <button
              type="button"
              className="btn btn--small"
              onClick={() => downloadJsonFile(activeFileName, activeContent)}
            >
              Download {activeFileName}
            </button>
          </div>

          <pre className="artifact-preview" data-testid="node-artifact-preview">
            {activeContent}
          </pre>
        </div>
      )}
    </section>
  );
}
