// CallReady's hybrid engine on Firebase AI Logic.
// Every call goes through getGenerativeModel with an explicit InferenceMode chosen by route.js,
// and every call is logged for the Hybrid inspector: requested mode, where it really ran
// (response.inferenceSource), time to first token, total time and bytes sent to the cloud.
import { getGenerativeModel, InferenceMode, InferenceSource, Schema } from 'firebase/ai';
import { ai, settings } from './firebase.js';
import { MODES } from './route.js';
import { bytes } from './text.js';

const SDK_MODE = {
  [MODES.ONLY_ON_DEVICE]: InferenceMode.ONLY_ON_DEVICE,
  [MODES.PREFER_ON_DEVICE]: InferenceMode.PREFER_ON_DEVICE,
  [MODES.ONLY_IN_CLOUD]: InferenceMode.ONLY_IN_CLOUD,
  [MODES.PREFER_IN_CLOUD]: InferenceMode.PREFER_IN_CLOUD,
};
export const MODE_LABEL = {
  [MODES.ONLY_ON_DEVICE]: 'ONLY_ON_DEVICE',
  [MODES.PREFER_ON_DEVICE]: 'PREFER_ON_DEVICE',
  [MODES.ONLY_IN_CLOUD]: 'ONLY_IN_CLOUD',
  [MODES.PREFER_IN_CLOUD]: 'PREFER_IN_CLOUD',
};

// ---------- output shapes (one schema per job, written twice: JSON Schema for Nano, Schema for the cloud) ----------
const COACH_DEVICE = {
  type: 'object',
  properties: { strength: { type: 'string' }, tip: { type: 'string' } },
  required: ['strength', 'tip'],
};
const COACH_CLOUD = Schema.object({ properties: { strength: Schema.string(), tip: Schema.string() } });

const SCORE_DEVICE = {
  type: 'object',
  properties: {
    criterion: { type: 'string' }, score: { type: 'integer', minimum: 1, maximum: 5 },
    evidence: { type: 'string' }, fix: { type: 'string' },
  },
  required: ['criterion', 'score', 'evidence', 'fix'],
};
const QUICK_DEVICE = {
  type: 'object',
  properties: { summary: { type: 'string' }, scores: { type: 'array', minItems: 5, maxItems: 5, items: SCORE_DEVICE } },
  required: ['summary', 'scores'],
};
const SCORE_CLOUD = Schema.object({
  properties: { criterion: Schema.string(), score: Schema.integer(), evidence: Schema.string(), fix: Schema.string() },
});
const DEEP_CLOUD = Schema.object({
  properties: {
    summary: Schema.string(),
    scores: Schema.array({ items: SCORE_CLOUD }),
    best_moment: Schema.string(),
    rewrite: Schema.string(),
    next_steps: Schema.array({ items: Schema.string() }),
  },
});
const QUICK_CLOUD = Schema.object({ properties: { summary: Schema.string(), scores: Schema.array({ items: SCORE_CLOUD }) } });

const JOBS = {
  turn: { json: false, tokens: 160, temp: 0.8 },
  coach: { json: true, device: COACH_DEVICE, cloud: COACH_CLOUD, tokens: 220, temp: 0.3 },
  quick: { json: true, device: QUICK_DEVICE, cloud: QUICK_CLOUD, tokens: 900, temp: 0.2 },
  deep: { json: true, device: QUICK_DEVICE, cloud: DEEP_CLOUD, tokens: 2200, temp: 0.2 },
};

const hasPromptApi = () => typeof globalThis.LanguageModel !== 'undefined';
const models = new Map();

function model(kind, mode, lang) {
  const job = JOBS[kind];
  const cloudModel = kind === 'deep' ? settings.reviewModel : settings.cloudModel;
  const key = `${kind}|${mode}|${lang}|${cloudModel}`;
  if (!models.has(key)) {
    const generationConfig = { temperature: job.temp, maxOutputTokens: job.tokens };
    if (job.json) Object.assign(generationConfig, { responseMimeType: 'application/json', responseSchema: job.cloud });
    const onDeviceParams = {
      createOptions: {
        expectedInputs: [{ type: 'text', languages: ['en', lang] }],
        expectedOutputs: [{ type: 'text', languages: [lang] }],
        temperature: job.temp,
        topK: 3,
      },
    };
    if (job.json) onDeviceParams.promptOptions = { responseConstraint: job.device };
    models.set(key, getGenerativeModel(ai, { mode: SDK_MODE[mode], inCloudParams: { model: cloudModel, generationConfig }, onDeviceParams }));
  }
  return models.get(key);
}

/** 'available' | 'downloadable' | 'downloading' | 'unavailable' | 'unsupported' */
export async function deviceStatus(lang = 'en') {
  if (!hasPromptApi()) return 'unsupported';
  try {
    return await globalThis.LanguageModel.availability({
      expectedInputs: [{ type: 'text', languages: ['en', lang] }],
      expectedOutputs: [{ type: 'text', languages: [lang] }],
    });
  } catch {
    return 'unavailable';
  }
}

/** Starts the Gemini Nano download (must run from a click). onProgress(0..1). */
export async function prepareDevice(lang, onProgress) {
  if (!hasPromptApi()) return false;
  try {
    await model('turn', MODES.PREFER_ON_DEVICE, lang).initializeDeviceModel((p) => onProgress && onProgress(p));
    return true;
  } catch {
    return false;
  }
}

// ---------- the call log ----------
const listeners = new Set();
export const log = [];
export function onLog(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const emit = () => listeners.forEach((fn) => fn(log));

function parseJson(text) {
  const t = String(text || '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  try { return JSON.parse(t); } catch {
    const a = t.indexOf('{');
    const b = t.lastIndexOf('}');
    if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
    throw new Error('The AI answer was not readable.');
  }
}

const TIMEOUT_MS = 150000; // CPU-only laptops can take a minute on device

/**
 * Runs one AI job. opts: { kind, mode, reasons, prompt, lang, onText(text) for streaming turns }.
 * Returns { text | data, source, ms }.
 */
export async function runAI({ kind, mode, reasons, prompt, lang = 'en', onText }) {
  const ev = {
    id: log.length + 1, kind, mode, modeLabel: MODE_LABEL[mode], reasons: reasons || [],
    status: 'running', source: null, firstMs: null, ms: null, promptBytes: bytes(prompt), sent: null, at: new Date(),
  };
  log.unshift(ev);
  emit();
  const t0 = performance.now();
  let timer;
  try {
    const m = model(kind, mode, lang);
    const work = (async () => {
      if (kind === 'turn') {
        const res = await m.generateContentStream(prompt);
        let text = '';
        for await (const chunk of res.stream) {
          const piece = chunk.text();
          if (piece && ev.firstMs === null) { ev.firstMs = Math.round(performance.now() - t0); emit(); }
          text += piece;
          if (onText) onText(text);
        }
        const final = await res.response;
        return { text, source: final.inferenceSource };
      }
      const res = await m.generateContent(prompt);
      ev.firstMs = Math.round(performance.now() - t0);
      return { data: parseJson(res.response.text()), source: res.response.inferenceSource };
    })();
    const out = await Promise.race([work, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('The AI took too long.')), TIMEOUT_MS); })]);
    const where = out.source === InferenceSource.ON_DEVICE ? 'device'
      : out.source === InferenceSource.IN_CLOUD ? 'cloud'
        : (mode === MODES.ONLY_ON_DEVICE ? 'device' : 'cloud');
    Object.assign(ev, {
      status: 'done', source: where, ms: Math.round(performance.now() - t0),
      sent: where === 'device' ? 0 : ev.promptBytes,
    });
    if (mode === MODES.PREFER_ON_DEVICE && where === 'cloud') ev.reasons = [...ev.reasons, 'The SDK fell back to the cloud for this call.'];
    emit();
    return { ...out, source: where, ms: ev.ms };
  } catch (err) {
    Object.assign(ev, { status: 'failed', ms: Math.round(performance.now() - t0), error: String(err.message || err).slice(0, 140) });
    emit();
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function totals() {
  const done = log.filter((e) => e.status === 'done');
  const dev = done.filter((e) => e.source === 'device');
  const cloud = done.filter((e) => e.source === 'cloud');
  const avg = (a, k) => (a.length ? Math.round(a.reduce((s, e) => s + (e[k] || 0), 0) / a.length) : null);
  return {
    device: dev.length, cloud: cloud.length, failed: log.filter((e) => e.status === 'failed').length,
    sent: cloud.reduce((s, e) => s + (e.sent || 0), 0),
    devMs: avg(dev, 'firstMs'), cloudMs: avg(cloud, 'firstMs'),
  };
}
