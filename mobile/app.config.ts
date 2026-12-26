import { AndroidConfig, withAndroidManifest } from 'expo/config-plugins';
import type { ExpoConfig } from 'expo/config';

// Public identifier of @rosy179/gi-cung-duoc; the env var only overrides it.
const easProjectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID?.trim() || '411bf7e3-cf2c-4fc3-8d4d-45c0ed954aa9';
const appEnv = process.env.EXPO_PUBLIC_APP_ENV?.trim();
const sentryOrg = process.env.SENTRY_ORG?.trim();
const sentryProject = process.env.SENTRY_PROJECT?.trim();
// The Firebase client file arrives as an EAS file variable; it is never committed.
const googleServicesFile = process.env.GOOGLE_SERVICES_JSON?.trim();
// Without that file a build ships with push turned on but no phone can ever get a token (ADR-035).
if (process.env.EXPO_PUBLIC_REMOTE_PUSH === '1' && !googleServicesFile && process.env.EAS_BUILD === 'true') {
  throw new Error('GOOGLE_SERVICES_JSON is missing: add the google-services.json file variable to this EAS environment.');
}

const extra: Record<string, unknown> = {};
if (appEnv) extra.appEnv = appEnv;
if (easProjectId) extra.eas = { projectId: easProjectId };

/**
 * Firebase Messaging registers with Google as soon as the app starts, before anyone allows notifications.
 * With auto-init off it only does so when the push driver asks for a token (ADR-035, TC-SEC-012).
 * The QR reader (ML Kit) also reports usage to Google while scanning. Without this service its reports have no
 * way out and are dropped; reading codes and receiving pushes do not use it.
 */
const GOOGLE_USAGE_REPORTS = 'com.google.android.datatransport.runtime.backends.TransportBackendDiscovery';
const withoutUnaskedGoogleTraffic = (input: ExpoConfig): ExpoConfig => withAndroidManifest(input, result => {
  const application = AndroidConfig.Manifest.getMainApplicationOrThrow(result.modResults);
  AndroidConfig.Manifest.addMetaDataItemToMainApplication(application, 'firebase_messaging_auto_init_enabled', 'false');
  AndroidConfig.Manifest.ensureToolsAvailable(result.modResults);
  application.service = [
    ...(application.service ?? []).filter(service => service.$['android:name'] !== GOOGLE_USAGE_REPORTS),
    { $: { 'android:name': GOOGLE_USAGE_REPORTS, 'tools:node': 'remove' } as { 'android:name': string } },
  ];
  return result;
});

const config: ExpoConfig = {
  name: 'Gì Cũng Được',
  slug: 'gi-cung-duoc',
  owner: 'rosy179',
  version: '1.0.1',
  icon: './assets/brand/gi-cung-duoc-icon.png',
  scheme: 'gi-cung-duoc',
  orientation: 'default',
  userInterfaceStyle: 'automatic',
  platforms: ['android'],
  android: {
    package: 'vn.gicungduoc.mobile',
    ...(googleServicesFile ? { googleServicesFile } : {}),
    adaptiveIcon: {
      foregroundImage: './assets/brand/gi-cung-duoc-adaptive-foreground.png',
      backgroundColor: '#4DC14C',
    },
    // Expo SDK 58 defaults compileSdkVersion 37 and targetSdkVersion 36 (>= Play Store requirement).
    permissions: [
      'android.permission.CAMERA',
      'android.permission.POST_NOTIFICATIONS',
    ],
    // Camera is needed for QR scanning. The app never uses location (ADR-033) or audio recording.
    // Overlay and shared-storage permissions come from the Expo template and expo-file-system; the app uses neither.
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.ACCESS_COARSE_LOCATION',
      'android.permission.ACCESS_FINE_LOCATION',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      // expo-secure-store declares these for biometric-gated values, which the app never stores.
      'android.permission.USE_BIOMETRIC',
      'android.permission.USE_FINGERPRINT',
    ],
    // The local outbox database can hold unsent ballot drafts, so it must not be copied into device backups.
    allowBackup: false,
  },
  plugins: [
    'expo-router',
    // Android shows the small icon as a silhouette: a white mark on a transparent background.
    ['expo-notifications', { icon: './assets/brand/gi-cung-duoc-notification-icon.png', color: '#4DC14C' }],
    'expo-system-ui',
    'expo-sqlite',
    'expo-image',
    ...(sentryOrg && sentryProject
      ? [['@sentry/react-native/expo', { organization: sentryOrg, project: sentryProject }] as [string, Record<string, string>]]
      : []),
    [
      'expo-splash-screen',
      {
        backgroundColor: '#FFFCF3',
        image: './assets/brand/gi-cung-duoc-splash.png',
        imageWidth: 220,
        resizeMode: 'contain',
        dark: {
          backgroundColor: '#13161B',
          image: './assets/brand/gi-cung-duoc-splash.png',
        },
      },
    ],
    ['expo-secure-store', { configureAndroidBackup: true }],
    [
      'expo-camera',
      {
        cameraPermission: 'Cho phép Gì Cũng Được dùng camera để quét mã QR vào phòng.',
        recordAudioAndroid: false,
      },
    ],
  ],
  ...(Object.keys(extra).length > 0 ? { extra } : {}),
};

export default withoutUnaskedGoogleTraffic(config);
