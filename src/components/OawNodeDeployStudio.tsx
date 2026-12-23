/**
 * OAW Publisher Node Deploy Studio.
 *
 * Lets literary magazine editors, contributors, and hackathon judges compile
 * ANY WaveHunter Opportunity (real, custom, or live) into a deploy-ready
 * Open Agentic Web MVP Profile 0.2 static Publisher Node with live WebCrypto
 * SHA-256 digests, Cloudflare Pages `_headers`, and bilingual DEPLOY.md.
 */

import { useEffect, useMemo, useState } from 'react';
import type { Opportunity } from '../domain/opportunity';
import {
  compileOpportunityToOawNode,
  computeBundleChecksums,
  serializeDeployPackageJson,
  slugifyPublisher,
  toNetworkName,
} from '../nodeBuilder/nodeCompiler';
import { useI18n } from '../i18n/I18nContext';

interface OawNodeDeployStudioProps {
  readonly opportunities: readonly Opportunity[];
}

function downloadTextFile(fileName: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function OawNodeDeployStudio({
  opportunities,
}: OawNodeDeployStudioProps): React.ReactElement {
  const { t } = useI18n();
  const [selectedOppId, setSelectedOppId] = useState<string>(() => opportunities[0]?.id ?? '');
  const selectedOpp = useMemo(
    () => opportunities.find((o) => o.id === selectedOppId) ?? opportunities[0],
    [opportunities, selectedOppId],
  );

  const [slugInput, setSlugInput] = useState<string>(() =>
    selectedOpp !== undefined ? slugifyPublisher(selectedOpp.publisher) : 'publisher-node',
  );
  const [networkInput, setNetworkInput] = useState<string>(() =>
    selectedOpp !== undefined ? toNetworkName(selectedOpp.publisher) : 'literary_publisher',
  );
  const [originHint, setOriginHint] = useState<string>(() =>
    selectedOpp !== undefined
      ? `https://${slugifyPublisher(selectedOpp.publisher)}.pages.dev`
      : 'https://publisher-node.pages.dev',
  );
  const [includeLinks, setIncludeLinks] = useState(true);
  const [activeFileName, setActiveFileName] = useState('agent-manifest.json');
  const [checksums, setChecksums] = useState<Readonly<Record<string, string>>>({});
  const [copiedFlag, setCopiedFlag] = useState(false);

  const handleSelectOpportunity = (oppId: string) => {
    setSelectedOppId(oppId);
    const nextOpp = opportunities.find((o) => o.id === oppId);
    if (nextOpp !== undefined) {
      const nextSlug = slugifyPublisher(nextOpp.publisher);
      setSlugInput(nextSlug);
      setNetworkInput(toNetworkName(nextOpp.publisher));
      setOriginHint(`https://${nextSlug}.pages.dev`);
    }
  };

  const compiled = useMemo(() => {
    if (selectedOpp === undefined) return null;
    return compileOpportunityToOawNode(selectedOpp, {
      slug: slugInput,
      networkName: networkInput,
      includeLinksFile: includeLinks,
      originHint,
    });
  }, [selectedOpp, slugInput, networkInput, includeLinks, originHint]);

  useEffect(() => {
    let cancelled = false;
    if (compiled === null || !compiled.ok) {
      setChecksums({});
      return;
    }
    void computeBundleChecksums(compiled.files).then((map) => {
      if (!cancelled) setChecksums(map);
    });
    return () => {
      cancelled = true;
    };
  }, [compiled]);

  const activeFile = useMemo(() => {
    if (compiled === null || !compiled.ok) return undefined;
    return compiled.files.find((f) => f.fileName === activeFileName) ?? compiled.files[0];
  }, [compiled, activeFileName]);

  const handleCopyActive = () => {
    if (activeFile === undefined) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard !== undefined) {
      void navigator.clipboard.writeText(activeFile.content).then(() => {
        setCopiedFlag(true);
        window.setTimeout(() => setCopiedFlag(false), 1800);
      });
    }
  };

  if (selectedOpp === undefined) {
    return <></>;
  }

  return (
    <section
      className="panel studio-pro-panel"
      aria-labelledby="oaw-node-studio-heading"
      data-testid="oaw-node-deploy-studio"
    >
      <div className="studio-pro__header">
        <div>
          <span className="studio-pro__kicker">{t('nodeStudio.kicker')}</span>
          <h2 id="oaw-node-studio-heading" className="studio-pro__title">
            {t('nodeStudio.title')}
          </h2>
          <p className="studio-pro__subtitle">{t('nodeStudio.subtitle')}</p>
        </div>
        {compiled !== null && compiled.ok && (
          <span
            className={`badge ${compiled.allChecksPassed ? 'badge--ok' : 'badge--danger'}`}
            data-testid="node-studio-status-badge"
          >
            {compiled.allChecksPassed ? t('nodeStudio.allPassed') : t('nodeStudio.hasFailures')}
          </span>
        )}
      </div>

      <p className="studio-pro__notice">{t('nodeStudio.honestyNotice')}</p>

      <div className="studio-pro__form-grid">
        <label className="studio-pro__field studio-pro__field--full">
          <span>{t('nodeStudio.sourceLabel')}</span>
          <select
            value={selectedOpp.id}
            onChange={(e) => handleSelectOpportunity(e.currentTarget.value)}
            data-testid="node-studio-source-select"
          >
            {opportunities.map((opp) => (
              <option key={opp.id} value={opp.id}>
                {opp.publisher} — {opp.title}
              </option>
            ))}
          </select>
        </label>

        <label className="studio-pro__field">
          <span>{t('nodeStudio.slugLabel')}</span>
          <input
            type="text"
            value={slugInput}
            onChange={(e) => setSlugInput(e.currentTarget.value)}
            data-testid="node-studio-slug-input"
          />
        </label>

        <label className="studio-pro__field">
          <span>{t('nodeStudio.networkLabel')}</span>
          <input
            type="text"
            value={networkInput}
            onChange={(e) => setNetworkInput(e.currentTarget.value)}
            data-testid="node-studio-network-input"
          />
        </label>

        <label className="studio-pro__field studio-pro__field--full">
          <span>{t('nodeStudio.originHintLabel')}</span>
          <input
            type="url"
            value={originHint}
            onChange={(e) => setOriginHint(e.currentTarget.value)}
            data-testid="node-studio-origin-input"
          />
        </label>

        <label className="studio-pro__checkbox">
          <input
            type="checkbox"
            checked={includeLinks}
            onChange={(e) => setIncludeLinks(e.currentTarget.checked)}
          />
          <span>{t('nodeStudio.includeLinks')}</span>
        </label>
      </div>

      {compiled !== null && !compiled.ok && (
        <div className="studio-pro__error" role="alert" data-testid="node-studio-error">
          {compiled.errors.join(' | ')}
        </div>
      )}

      {compiled !== null && compiled.ok && (
        <>
          <div className="studio-pro__split-meta">
            <div className="studio-pro__card">
              <h3 className="studio-pro__card-title">{t('nodeStudio.checksHeading')}</h3>
              <ul className="studio-pro__check-list" data-testid="node-studio-checks">
                {compiled.checks.map((check) => (
                  <li key={check.id} className="studio-pro__check-item">
                    <span
                      className={`badge ${check.status === 'pass' ? 'badge--ok' : 'badge--danger'}`}
                    >
                      {check.status === 'pass' ? 'PASS' : 'FAIL'}
                    </span>
                    <span>{check.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="studio-pro__card">
              <h3 className="studio-pro__card-title">{t('nodeStudio.checksumHeading')}</h3>
              <ul className="studio-pro__checksum-list" data-testid="node-studio-checksums">
                {compiled.files.map((file) => {
                  const digest = checksums[file.fileName];
                  return (
                    <li key={file.fileName} className="studio-pro__checksum-item">
                      <code>{file.fileName}</code>
                      <span className="tabular-num">{file.bytes} B</span>
                      <code className="studio-pro__hash">
                        {digest !== undefined ? `sha256:${digest.slice(0, 14)}` : '…'}
                      </code>
                    </li>
                  );
                })}
              </ul>
            </div>
          </div>

          <div className="studio-pro__file-tabs" role="group" aria-label="Compiled node files">
            {compiled.files.map((file) => (
              <button
                key={file.fileName}
                type="button"
                aria-pressed={activeFile?.fileName === file.fileName}
                className={`studio-pro__file-tab${
                  activeFile?.fileName === file.fileName ? ' studio-pro__file-tab--active' : ''
                }`}
                onClick={() => setActiveFileName(file.fileName)}
                data-testid={`node-studio-tab-${file.fileName}`}
              >
                {file.fileName}
              </button>
            ))}
          </div>

          {activeFile !== undefined && (
            <div className="studio-pro__viewer">
              <div className="studio-pro__actions">
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={handleCopyActive}
                  data-testid="node-studio-copy-btn"
                >
                  {copiedFlag ? t('nodeStudio.copied') : t('nodeStudio.copyFile')}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() =>
                    downloadTextFile(activeFile.fileName, activeFile.content, activeFile.mimeType)
                  }
                >
                  {t('nodeStudio.downloadFile')}
                </button>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={() =>
                    downloadTextFile(
                      `${compiled.slug}-oaw-node-bundle.json`,
                      serializeDeployPackageJson(compiled, checksums),
                      'application/json',
                    )
                  }
                  data-testid="node-studio-export-bundle-btn"
                >
                  {t('nodeStudio.downloadBundle')}
                </button>
              </div>
              <pre className="studio-pro__code" data-testid="node-studio-code-preview">
                {activeFile.content}
              </pre>
            </div>
          )}
        </>
      )}
    </section>
  );
}
