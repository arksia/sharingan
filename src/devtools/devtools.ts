// 创建 DevTools Panel
chrome.devtools.panels.create(
  'Sharingan',
  'icons/icon48.png',
  'src/devtools/panel.html',
  () => {
    console.log('[Sharingan] DevTools panel created');
  }
);
