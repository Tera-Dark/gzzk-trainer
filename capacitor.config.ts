const config = {
  appId: 'com.teradark.gzzk',
  appName: '穗考',
  webDir: 'dist',
  backgroundColor: '#F5F5F7',
  android: {
    backgroundColor: '#F5F5F7',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  plugins: {
    LiveUpdate: {
      appId: 'com.teradark.gzzk',
      autoDeleteBundles: true,
      readyTimeout: 10000,
    },
  },
};

export default config;
