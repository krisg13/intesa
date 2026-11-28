import type { CapacitorConfig } from '@capacitor/cli';

// The phone shells wrap the same build the website serves (dist/). The paper colour shows while the page loads,
// and the page draws under the status bar and home indicator, handling the safe areas itself.
const config: CapacitorConfig = {
  appId: 'ai.auvo.Intesa',
  appName: 'Intesa',
  webDir: 'dist',
  backgroundColor: '#fffff8',
  ios: { contentInset: 'never' },
  // While Intesa is one person's test build, the phone app opens the published website instead of the copy it carries,
  // so a push to main reaches the phone without a cable. The speech and contact plugins work the same either way.
  // Take `server` out before a TestFlight or App Store build: those should carry their own copy and work offline.
  server: { url: 'https://krisg13.github.io/intesa/', errorPath: 'offline.html' },
};

export default config;
