/**
 * Persistent Fictional Demo Sandbox Banner & Interactive Workflow Stepper.
 *
 * Shown across all workspace tabs whenever the user is in Synthetic Demo mode
 * (`catalogSource === 'synthetic'`), making the fictional provenance, isolated
 * Demo Tracker state, one-click reset, and end-to-end writer journey obvious.
 */

import type { WorkspaceTab } from './shell/navigationConfig';
import { useI18n } from '../i18n/I18nContext';

interface FictionalDemoSandboxBannerProps {
  readonly activeTab: WorkspaceTab;
  readonly demoSubmissionCount: number;
  readonly onSelectTab: (tab: WorkspaceTab) => void;
  readonly onResetDemo: () => void;
  readonly onExitSandbox: () => void;
}

const SANDBOX_STEPS: readonly {
  readonly step: number;
  readonly tab: WorkspaceTab;
  readonly labelKey:
    | 'sandbox.stepDiscover'
    | 'sandbox.stepEligibility'
    | 'sandbox.stepCompare'
    | 'sandbox.stepCampaign'
    | 'sandbox.stepTracker';
}[] = [
  { step: 1, tab: 'discovery', labelKey: 'sandbox.stepDiscover' },
  { step: 2, tab: 'eligibility', labelKey: 'sandbox.stepEligibility' },
  { step: 3, tab: 'compare', labelKey: 'sandbox.stepCompare' },
  { step: 4, tab: 'scheduler', labelKey: 'sandbox.stepCampaign' },
  { step: 5, tab: 'tracker', labelKey: 'sandbox.stepTracker' },
];

export function FictionalDemoSandboxBanner({
  activeTab,
  demoSubmissionCount,
  onSelectTab,
  onResetDemo,
  onExitSandbox,
}: FictionalDemoSandboxBannerProps): React.ReactElement {
  const { t } = useI18n();

  return (
    <section
      className="demo-sandbox-banner"
      aria-label={t('sandbox.title')}
      data-testid="fictional-demo-sandbox-banner"
    >
      <div className="demo-sandbox-banner__top">
        <div className="demo-sandbox-banner__identity">
          <span className="demo-sandbox-banner__pill" data-testid="demo-sandbox-pill">
            {t('sandbox.badge')}
          </span>
          <strong className="demo-sandbox-banner__title">{t('sandbox.title')}</strong>
        </div>
        <div className="demo-sandbox-banner__actions">
          <button
            type="button"
            className="btn-secondary btn-compact"
            onClick={onResetDemo}
            data-testid="demo-sandbox-reset"
          >
            {t('sandbox.resetBtn')}
          </button>
          <button
            type="button"
            className="btn-secondary btn-compact"
            onClick={onExitSandbox}
            data-testid="demo-sandbox-exit"
          >
            {t('sandbox.exitBtn')}
          </button>
        </div>
      </div>

      <p className="demo-sandbox-banner__promise">{t('sandbox.promise')}</p>
      <p className="demo-sandbox-banner__isolation" data-testid="demo-sandbox-isolation-note">
        {t('sandbox.isolationNote')} ({demoSubmissionCount} {t('sandbox.loggedCountLabel')})
      </p>

      <nav
        className="demo-sandbox-stepper"
        aria-label={t('sandbox.stepperAria')}
        data-testid="demo-sandbox-stepper"
      >
        {SANDBOX_STEPS.map((item) => {
          const isActive = activeTab === item.tab;
          return (
            <button
              key={item.tab}
              type="button"
              className={`demo-sandbox-step ${isActive ? 'demo-sandbox-step--active' : ''}`}
              aria-current={isActive ? 'step' : undefined}
              onClick={() => onSelectTab(item.tab)}
              data-testid={`demo-step-${item.tab}`}
            >
              <span className="demo-sandbox-step__num">{item.step}</span>
              <span>{t(item.labelKey)}</span>
            </button>
          );
        })}
      </nav>
    </section>
  );
}
