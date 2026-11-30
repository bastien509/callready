// Router rules: where each AI call is allowed to run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { route, MODES } from '../src/route.js';

const base = { policy: 'smart', online: true, nano: 'available', deviceEnabled: true, lang: 'en' };

test('smart + Nano ready: device first', () => {
  assert.equal(route('turn', base).mode, MODES.PREFER_ON_DEVICE);
});
test('smart + no Nano: still PREFER_ON_DEVICE so the SDK falls back to the cloud', () => {
  const r = route('turn', { ...base, nano: 'unsupported' });
  assert.equal(r.mode, MODES.PREFER_ON_DEVICE);
  assert.match(r.reasons.join(' '), /falls back/);
});
test('device-only never reaches the cloud, and refuses when there is no Nano', () => {
  assert.equal(route('turn', { ...base, policy: 'device' }).mode, MODES.ONLY_ON_DEVICE);
  const r = route('turn', { ...base, policy: 'device', nano: 'unavailable' });
  assert.equal(r.mode, null);
  assert.equal(r.blocked, 'no-nano');
});
test('offline forces ONLY_ON_DEVICE, even when the user chose Cloud', () => {
  assert.equal(route('turn', { ...base, online: false, policy: 'cloud' }).mode, MODES.ONLY_ON_DEVICE);
  assert.equal(route('coach', { ...base, online: false, nano: 'unsupported' }).blocked, 'offline');
});
test('Remote Config kill switch keeps everything in the cloud', () => {
  assert.equal(route('turn', { ...base, deviceEnabled: false }).mode, MODES.ONLY_IN_CLOUD);
  assert.equal(route('turn', { ...base, policy: 'device', deviceEnabled: false }).blocked, 'killswitch');
});
test('deep review: cloud only, and never without consent or offline', () => {
  assert.equal(route('deep', base).blocked, 'consent');
  assert.equal(route('deep', { ...base, consent: true }).mode, MODES.ONLY_IN_CLOUD);
  assert.equal(route('deep', { ...base, consent: true, online: false }).blocked, 'offline');
});
test('every decision explains itself', () => {
  for (const kind of ['turn', 'coach', 'quick', 'deep']) {
    for (const policy of ['device', 'smart', 'cloud']) {
      for (const nano of ['available', 'downloadable', 'unavailable']) {
        for (const online of [true, false]) {
          const r = route(kind, { ...base, policy, nano, online, consent: true });
          assert.ok(r.reasons.length > 0, `${kind}/${policy}/${nano}/${online}`);
          if (!online) assert.notEqual(r.mode, MODES.ONLY_IN_CLOUD, 'no cloud mode while offline');
        }
      }
    }
  }
});
