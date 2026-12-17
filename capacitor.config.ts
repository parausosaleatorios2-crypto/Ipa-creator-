import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'studio.oryon.app',          // Identificador do app (Bundle ID) — altere se quiser
  appName: 'ORYON Studio',
  webDir: 'dist',
  backgroundColor: '#0A0C0B',
  ios: {
    contentInset: 'never',
    scheme: 'ORYON Studio',
    backgroundColor: '#0A0C0B',
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: { launchShowDuration: 300, launchAutoHide: true, backgroundColor: '#0A0C0B', showSpinner: false },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
    StatusBar: { style: 'LIGHT', overlaysWebView: true },
  },
};

export default config;
