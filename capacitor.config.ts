import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'studio.oryon.app',          // Identificador do app (Bundle ID) — altere se quiser
  appName: 'ORYON Studio',
  webDir: 'dist',
  backgroundColor: '#F4F6F2',
  ios: {
    contentInset: 'never',
    scheme: 'ORYON Studio',
    backgroundColor: '#F4F6F2',
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: { launchShowDuration: 900, launchAutoHide: true, backgroundColor: '#F4F6F2', showSpinner: false },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
    StatusBar: { style: 'LIGHT', overlaysWebView: true },
  },
};

export default config;
