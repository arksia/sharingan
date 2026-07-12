import { defineManifest } from '@crxjs/vite-plugin';

export default defineManifest({
  manifest_version: 3,
  name: 'Sharingan',
  version: '0.1.0',
  description: 'Causality analyzer for event-driven DOM and CSS changes',
  icons: {
    16: 'icons/icon16.png',
    48: 'icons/icon48.png',
    128: 'icons/icon128.png',
  },
  action: {
    default_icon: {
      16: 'icons/icon16.png',
      48: 'icons/icon48.png',
    },
    default_title: 'Sharingan',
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
  web_accessible_resources: [
    {
      matches: ['<all_urls>'],
      resources: ['assets/main-world.js'],
    },
  ],
});
