// CallReady's router: picks the Firebase AI Logic inference mode for every AI call and says why.
// Pure functions (no Firebase import) so the rules are easy to read and to test.

export const MODES = {
  ONLY_ON_DEVICE: 'only_on_device',
  PREFER_ON_DEVICE: 'prefer_on_device',
  ONLY_IN_CLOUD: 'only_in_cloud',
  PREFER_IN_CLOUD: 'prefer_in_cloud',
};

export const KINDS = {
  turn: 'Interviewer turn',
  coach: 'Coach tip',
  quick: 'Quick review',
  deep: 'Deep review',
};

/**
 * @param {string} kind turn | coach | quick | deep
 * @param {object} ctx  { policy: 'device'|'smart'|'cloud', online, nano: 'available'|'downloadable'|'downloading'|'unavailable'|'unsupported',
 *                        deviceEnabled, lang, consent }
 * @returns {{ mode: string|null, reasons: string[], blocked?: string }}
 */
export function route(kind, ctx) {
  const reasons = [];
  const nanoReady = ctx.nano === 'available';
  const nanoPossible = nanoReady || ctx.nano === 'downloadable' || ctx.nano === 'downloading';
  const deviceOk = ctx.deviceEnabled !== false;

  if (!deviceOk) reasons.push('Remote Config turned on-device answers off (kill switch).');

  // The deep review is a bigger job: it always runs in the cloud, and only after the person agrees.
  if (kind === 'deep') {
    if (!ctx.online) return { mode: null, reasons: ['You are offline. The deep review needs the cloud.'], blocked: 'offline' };
    if (!ctx.consent) return { mode: null, reasons: ['The deep review sends your answers to the cloud, so it waits for your yes.'], blocked: 'consent' };
    reasons.push('Deep review reads the whole interview with a larger cloud model.');
    reasons.push('Names, emails and phone numbers were removed on this device before sending.');
    return { mode: MODES.ONLY_IN_CLOUD, reasons };
  }

  if (ctx.policy === 'device') {
    reasons.push('You chose "On this device only": nothing leaves your computer.');
    if (!deviceOk) return { mode: null, reasons, blocked: 'killswitch' };
    if (!nanoPossible) return { mode: null, reasons: [...reasons, 'This browser has no Gemini Nano, so device-only practice cannot run here.'], blocked: 'no-nano' };
    return { mode: MODES.ONLY_ON_DEVICE, reasons };
  }

  if (!ctx.online) {
    reasons.push('You are offline, so only the on-device model can answer.');
    if (!deviceOk || !nanoPossible) return { mode: null, reasons: [...reasons, 'No on-device model here, so wait for a connection.'], blocked: 'offline' };
    return { mode: MODES.ONLY_ON_DEVICE, reasons };
  }

  if (ctx.policy === 'cloud') {
    reasons.push('You chose "Cloud": every answer comes from Gemini in the cloud.');
    return { mode: MODES.ONLY_IN_CLOUD, reasons };
  }

  // Smart (default): device first, cloud only as the fallback.
  if (deviceOk && nanoReady) {
    reasons.push('Gemini Nano is ready on this device: free, private and works offline.');
    reasons.push(kind === 'turn' ? 'Your practice answers stay on this computer.' : 'Short coaching jobs fit the small model well.');
    return { mode: MODES.PREFER_ON_DEVICE, reasons };
  }
  if (deviceOk && nanoPossible) {
    reasons.push('Gemini Nano is still downloading, so the cloud answers until it is ready.');
    return { mode: MODES.PREFER_ON_DEVICE, reasons };
  }
  reasons.push(deviceOk ? 'This browser has no Gemini Nano, so the SDK falls back to Gemini in the cloud.' : 'The cloud answers while on-device is switched off.');
  return { mode: deviceOk ? MODES.PREFER_ON_DEVICE : MODES.ONLY_IN_CLOUD, reasons };
}
