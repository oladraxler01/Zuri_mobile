// Adds settings that depend on build-time environment variables to app.json.
//
// Google sign-in on iOS needs a URL scheme made from the iOS OAuth client ID
// (EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID, set as an EAS environment variable). The
// plugin refuses to build without it, so it is only added once the ID exists.
//
// Expo's Android template asks for "draw over other apps" (SYSTEM_ALERT_WINDOW).
// Only the development tools use it, so every other build removes it.
const DEV_ONLY_PERMISSION = 'android.permission.SYSTEM_ALERT_WINDOW';

function isDevelopmentBuild() {
  // EAS names the build profile; a local `expo run:android` only has .env.
  const env = process.env;
  return (env.EAS_BUILD_PROFILE || env.EXPO_PUBLIC_APP_ENV) === 'development';
}

module.exports = ({ config }) => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const plugins = [...(config.plugins ?? [])];
  if (iosClientId) {
    const prefix = iosClientId.replace(/\.apps\.googleusercontent\.com$/, '');
    plugins.push([
      '@react-native-google-signin/google-signin',
      { iosUrlScheme: `com.googleusercontent.apps.${prefix}` },
    ]);
  }
  const android = isDevelopmentBuild()
    ? config.android
    : {
        ...config.android,
        blockedPermissions: [...(config.android?.blockedPermissions ?? []), DEV_ONLY_PERMISSION],
      };
  // Android push needs Firebase's google-services.json. EAS gives its path in this
  // variable (a "file" environment variable); without it the app still builds.
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  return { ...config, android: googleServicesFile ? { ...android, googleServicesFile } : android, plugins };
};
