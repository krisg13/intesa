import type { CapacitorConfig } from '@capacitor/cli';

// The phone shells wrap the same build the website serves (dist/). The paper colour shows while the page loads,
// and the page draws under the status bar and home indicator, handling the safe areas itself.
const config: CapacitorConfig = {
  appId: 'ai.auvo.Intesa',
  appName: 'Intesa',
  webDir: 'dist',
  backgroundColor: '#fffff8',
  ios: { contentInset: 'never' },
};

export default config;
