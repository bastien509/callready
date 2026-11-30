// Firebase setup for CallReady: App Check, Remote Config and Firebase AI Logic.
// These web config values are public identifiers, not secrets.
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getRemoteConfig, fetchAndActivate, getValue, getAll } from 'firebase/remote-config';
import { getAI, GoogleAIBackend } from 'firebase/ai';

export const firebaseConfig = {
  apiKey: 'AIzaSyD1MnQxzeWJtUSflwRq6jZ977jBSEpsA6I',
  authDomain: 'callready-2cd25.firebaseapp.com',
  projectId: 'callready-2cd25',
  storageBucket: 'callready-2cd25.firebasestorage.app',
  messagingSenderId: '782820643586',
  appId: '1:782820643586:web:086c4e4000d241ce68a81b',
};
const RECAPTCHA_SITE_KEY = '6LdE9jkuAAAAAHRTVktFg1LC6RwLy78RFFiV0R2k';

export const app = initializeApp(firebaseConfig);

// App Check is enforced on Firebase AI Logic: every cloud call carries a reCAPTCHA Enterprise token.
// On localhost a debug token is used (register it in the console to test locally).
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}
try {
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY), isTokenAutoRefreshEnabled: true });
} catch { /* already initialised */ }

export const ai = getAI(app, { backend: new GoogleAIBackend() });

/** Values Remote Config can change without a new release. These are the in-app defaults. */
export const settings = {
  cloudModel: 'gemini-3.5-flash-lite', // interviewer when the device has no Gemini Nano
  reviewModel: 'gemini-3.5-flash', // deep review in the cloud
  deviceEnabled: true, // kill switch for on-device answers
  maxTurns: 7,
  shadowRate: 0, // share of device turns double-checked in the cloud (0 = off)
  source: 'defaults',
};
const RC_DEFAULTS = {
  callready_cloud_model: settings.cloudModel,
  callready_review_model: settings.reviewModel,
  callready_device_enabled: 'true',
  callready_max_turns: String(settings.maxTurns),
};

export async function loadRemoteConfig() {
  try {
    const rc = getRemoteConfig(app);
    rc.settings.minimumFetchIntervalMillis = 10 * 60 * 1000;
    rc.defaultConfig = RC_DEFAULTS;
    await fetchAndActivate(rc);
    settings.cloudModel = getValue(rc, 'callready_cloud_model').asString() || settings.cloudModel;
    settings.reviewModel = getValue(rc, 'callready_review_model').asString() || settings.reviewModel;
    settings.deviceEnabled = getValue(rc, 'callready_device_enabled').asBoolean();
    const t = getValue(rc, 'callready_max_turns').asNumber();
    if (t >= 4 && t <= 12) settings.maxTurns = t;
    const remote = Object.entries(getAll(rc)).some(([, v]) => v.getSource() === 'remote');
    settings.source = remote ? 'remote' : 'defaults';
  } catch {
    settings.source = 'defaults'; // offline or blocked: in-app defaults stay
  }
  return settings.source;
}
