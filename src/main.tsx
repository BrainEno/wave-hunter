import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ToastProvider } from './design-system/primitives/Toast';
import { ThemeProvider } from './design-system/theme/ThemeContext';
import { I18nProvider } from './i18n/I18nContext';
import './styles/tokens.css';
import './styles/reset-typography.css';
import './index.css';
import './styles/layout-shell.css';
import './styles/primitives.css';
import './styles/charts-showcase.css';
import './styles/patterns.css';
import './styles/discovery-views.css';
import './styles/editorial-overrides.css';
import './styles/swiss-grid.css';
import './styles/agent-workbench.css';
import './styles/live-discovery.css';
import './styles/studio-pro.css';
import './styles/print.css';

const container = document.getElementById('root');
if (container === null) {
  throw new Error('Root container #root was not found in the document.');
}

createRoot(container).render(
  <StrictMode>
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </I18nProvider>
    </ThemeProvider>
  </StrictMode>,
);
