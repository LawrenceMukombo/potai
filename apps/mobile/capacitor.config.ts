import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.lamtoninvestments.potai',
  appName: 'Potai',
  webDir: 'www',
  server: {
    url: 'https://potai.lamtoninvestments.com',
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: ['potai.lamtoninvestments.com', '*.lamtoninvestments.com'],
    errorPath: 'offline.html',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    appendUserAgent: 'PotaiAndroid/1.0.0',
    backgroundColor: '#198A00',
  },
  ios: {
    contentInset: 'automatic',
    appendUserAgent: 'PotaiIOS/1.0.0',
    backgroundColor: '#198A00',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1400,
      launchAutoHide: true,
      backgroundColor: '#198A00',
      androidSplashResourceName: 'splash',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#198A00',
      overlaysWebView: false,
    },
  },
};

export default config;
