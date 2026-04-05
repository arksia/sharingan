import React from 'react';
import { getUiLocale } from '@/shared/i18n';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

document.documentElement.lang = getUiLocale();

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
