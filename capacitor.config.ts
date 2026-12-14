import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'studio.oryon.app',          // Identificador do app (Bundle ID) — altere se quiser
  appName: 'ORYON Studio',
  webDir: 'dist',
  backgroundColor: '#202321',
  ios: {
    contentInset: 'never',
    scheme: 'ORYON Studio',
    backgroundColor: '#202321',
    limitsNavigationsToAppBoundDomains: false,
  },
  plugins: {
    SplashScreen: { launchShowDuration: 900, launchAutoHide: true, backgroundColor: '#202321', showSpinner: false },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
    StatusBar: { style: 'DARK', overlaysWebView: true },
  },
};

export default config;
