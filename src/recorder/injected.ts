declare global {
  interface Window {
    __SHARINGAN_RECORDER_PLACEHOLDER__?: {
      version: string;
      status: 'idle';
    };
  }
}

if (!window.__SHARINGAN_RECORDER_PLACEHOLDER__) {
  window.__SHARINGAN_RECORDER_PLACEHOLDER__ = {
    version: 'phase-0-shell',
    status: 'idle',
  };
}

export {};
