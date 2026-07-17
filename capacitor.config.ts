import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vi.chat',
  appName: 'ViChat',
  webDir: 'dist',
  server: {
    cleartext: true,
  },
};

export default config;
