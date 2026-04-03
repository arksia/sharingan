import React from 'react';
import { createRoot } from 'react-dom/client';
import PanelApp from './PanelApp';
import './panel.css';

const container = document.getElementById('root');
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <PanelApp />
    </React.StrictMode>
  );
}
