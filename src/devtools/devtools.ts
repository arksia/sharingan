import { createTranslator } from '@/shared/i18n';

const translator = createTranslator();

// Create the DevTools panel entry.
chrome.devtools.panels.create(
  translator.t('devtools.panelTitle'),
  'icons/icon48.png',
  'src/devtools/panel.html',
  () => {
    console.log('[Sharingan] DevTools panel created');
  }
);
