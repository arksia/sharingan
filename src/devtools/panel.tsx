import React from 'react';
import { getUiLocale } from '@/shared/i18n';
import { createRoot } from 'react-dom/client';
import PanelApp from './PanelApp';
import './panel.css';

document.documentElement.lang = getUiLocale();

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <PanelApp />
    </React.StrictMode>
  );
}
