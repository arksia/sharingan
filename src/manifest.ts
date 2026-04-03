import { defineManifest } from '@crxjs/vite-plugin';

export default defineManifest({
  manifest_version: 3,
  name: 'Sharingan',
  version: '0.1.0',
  description: 'DOM 变化分析工具 - 帮助前端工程师分析和复刻网站效果',
  icons: {
    16: 'icons/icon16.png',
    48: 'icons/icon48.png',
    128: 'icons/icon128.png',
  },
  action: {
    default_popup: 'src/popup/popup.html',
    default_icon: {
      16: 'icons/icon16.png',
      48: 'icons/icon48.png',
    },
    default_title: 'Sharingan - DOM 分析器',
  },
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  content_scripts: [
    {
      matches: ['<all_urls>'],
      js: ['src/content/index.ts'],
      run_at: 'document_start',
    },
  ],
  devtools_page: 'src/devtools/devtools.html',
  permissions: ['activeTab', 'scripting', 'storage', 'webNavigation'],
  host_permissions: ['<all_urls>'],
});
