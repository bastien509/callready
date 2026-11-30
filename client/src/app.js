// CallReady web app: setup, interview, review, and the live Hybrid inspector.
// Everything from the AI is shown with textContent, never innerHTML.
import { settings, loadRemoteConfig } from './firebase.js';
import { runAI, deviceStatus, prepareDevice, onLog, log, totals, MODE_LABEL } from './engine.js';
import { route, KINDS } from './route.js';
import { ROLES, COUNTRIES, roleById, stageFor, turnPrompt, cleanTurn, wrongScript, coachPrompt, reviewPrompt, RUBRIC } from './interview.js';
import { redact, answerMetrics, keepRealQuotes, bytes } from './text.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
};
const PREFS = 'callready_prefs';
const HISTORY = 'callready_history';
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
};

const state = {
  role: 'service', country: 'Dominican Republic', lang: 'en', policy: 'smart', tts: false, job: '',
  nano: 'unsupported', online: navigator.onLine,
  history: [], turn: 0, busy: false, asked: 0, done: false,
  ...store.get(PREFS, {}),
};
const savePrefs = () => store.set(PREFS, { role: state.role, country: state.country, lang: state.lang, policy: state.policy, tts: state.tts });
const ctx = (extra) => ({ policy: state.policy, online: state.online, nano: state.nano, deviceEnabled: settings.deviceEnabled, lang: state.lang, ...extra });

// ---------------------------------------------------------------- setup --
function renderRoles() {
  const box = $('roles');
  box.textContent = '';
  ROLES.forEach((r) => {
    const b = el('button', 'role');
    b.type = 'button';
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(r.id === state.role));
    b.append(el('b', null, r.title), el('span', null, r.short));
    b.addEventListener('click', () => { state.role = r.id; savePrefs(); renderRoles(); });
    box.append(b);
  });
}
function renderCountries() {
  const sel = $('country');
  COUNTRIES.forEach((c) => { const o = el('option', null, c); o.value = c; sel.append(o); });
  sel.value = COUNTRIES.includes(state.country) ? state.country : COUNTRIES[0];
  sel.addEventListener('change', () => { state.country = sel.value; savePrefs(); });
}
function bindSeg(selector, key, after) {
  document.querySelectorAll(selector).forEach((b) => {
    const val = b.dataset[key];
    b.setAttribute('aria-checked', String(state[key] === val));
    b.addEventListener('click', () => {
      state[key] = val;
      savePrefs();
      document.querySelectorAll(selector).forEach((x) => x.setAttribute('aria-checked', String(x.dataset[key] === val)));
      if (after) after();
    });
  });
}

// ------------------------------------------------------------ device AI --
const NANO_TEXT = {
  available: ['Gemini Nano is ready on this device', 'Practice runs on your computer: free, private, and it works offline.', 'ok', 'Nano ready'],
  downloadable: ['Gemini Nano can be downloaded', 'One-time download by Chrome (about 2 GB). Until then, Smart mode uses the cloud.', 'warn', 'Nano downloadable'],
  downloading: ['Gemini Nano is downloading…', 'Smart mode uses the cloud until it is ready.', 'warn', 'Nano downloading'],
  unavailable: ['Gemini Nano is not available on this device', 'This computer cannot run it. Smart mode uses Gemini in the cloud instead.', 'bad', 'Cloud only'],
  unsupported: ['This browser has no built-in Gemini Nano', 'Use desktop Chrome for on-device AI. Smart mode uses Gemini in the cloud.', 'bad', 'Cloud only'],
};
async function refreshNano() {
  state.nano = settings.deviceEnabled ? await deviceStatus(state.lang) : 'unavailable';
  const [title, sub, tone, short] = NANO_TEXT[state.nano] || NANO_TEXT.unsupported;
  $('nano-title').textContent = settings.deviceEnabled ? title : 'On-device answers are switched off';
  $('nano-sub').textContent = settings.deviceEnabled ? sub : 'Remote Config turned the on-device path off. The cloud answers.';
  $('nano-btn').hidden = state.nano !== 'downloadable';
  const pill = $('pill-nano');
  pill.className = `pill ${tone}`;
  pill.lastElementChild.textContent = short;
}
$('nano-btn').addEventListener('click', async () => {
  const btn = $('nano-btn');
  btn.disabled = true;
  $('nano-progress').hidden = false;
  const ok = await prepareDevice(state.lang, (p) => {
    const v = typeof p === 'number' ? p : (p && p.loaded) || 0;
    $('nano-progress').firstElementChild.style.width = `${Math.round(Math.min(1, v) * 100)}%`;
  });
  btn.disabled = false;
  $('nano-progress').hidden = true;
  if (!ok) toastMsg('setup-msg', 'Chrome could not download Gemini Nano here. Smart mode will use the cloud.');
  refreshNano();
});

function setNet() {
  state.online = navigator.onLine;
  const pill = $('pill-net');
  pill.className = `pill ${state.online ? 'ok' : 'warn'}`;
  pill.lastElementChild.textContent = state.online ? 'Online' : 'Offline: device only';
}
window.addEventListener('online', setNet);
window.addEventListener('offline', setNet);

function toastMsg(id, text) { $(id).textContent = text; }

// ------------------------------------------------------------ interview --
function show(screen) {
  ['setup', 'interview', 'review'].forEach((s) => { $(`screen-${s}`).hidden = s !== screen; });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

$('start').addEventListener('click', () => {
  const r = route('turn', ctx());
  if (r.blocked) { toastMsg('setup-msg', r.reasons[r.reasons.length - 1]); return; }
  toastMsg('setup-msg', '');
  state.job = $('job').value.trim().slice(0, 1500);
  state.tts = $('tts').checked;
  savePrefs();
  Object.assign(state, { history: [], turn: 0, asked: 0, done: false });
  $('thread').textContent = '';
  $('iv-role').textContent = `${roleById(state.role).title} · ${state.country}`;
  $('answer').placeholder = state.lang === 'es' ? 'Escribe tu respuesta como la dirías…' : 'Type your answer like you would say it…';
  setStages('hr');
  show('interview');
  nextTurn();
});

function setStages(now) {
  const order = ['hr', 'call', 'done'];
  document.querySelectorAll('#stages li').forEach((li) => {
    const i = order.indexOf(li.dataset.s);
    const cur = order.indexOf(now);
    li.className = i < cur ? 'done' : i === cur ? 'on' : '';
  });
}

function srcChip(source, ms, firstMs) {
  if (!source) return el('span', 'src wait', 'Thinking…');
  const t = firstMs ? ` · ${(firstMs / 1000).toFixed(1)} s` : ms ? ` · ${(ms / 1000).toFixed(1)} s` : '';
  return el('span', `src ${source}`, (source === 'device' ? 'On this device' : 'Cloud') + t);
}

async function nextTurn() {
  const role = roleById(state.role);
  const stage = stageFor(state.turn, settings.maxTurns);
  if (stage === 'call-start' || stage === 'call') setStages('call');
  const r = route('turn', ctx());
  if (r.blocked) { addSystem(r.reasons[r.reasons.length - 1]); return; }

  const msg = el('div', `msg ai typing${stage.startsWith('call') ? ' call' : ''}`);
  const who = el('div', 'who', stage.startsWith('call') && stage !== 'call-start' ? 'Customer (mock call)' : 'Ms. Reyes, recruiter');
  const chip = srcChip(null);
  who.append(chip);
  const bubble = el('div', 'bubble', '');
  msg.append(who, bubble);
  $('thread').append(msg);
  scrollThread();
  setBusy(true);
  try {
    const prompt = turnPrompt({ role, country: state.country, lang: state.lang, history: state.history, turn: state.turn, maxTurns: settings.maxTurns, job: state.job });
    const ask = (p, reasons) => runAI({
      kind: 'turn', mode: r.mode, reasons, lang: state.lang, prompt: p,
      onText: (t) => { bubble.textContent = cleanTurn(t); scrollThread(); },
    });
    let out = await ask(prompt, r.reasons);
    // A small model can drift into another language; check the script and ask once more.
    if (wrongScript(out.text)) {
      bubble.textContent = '';
      const lang = state.lang === 'es' ? 'Spanish' : 'English';
      out = await ask(`${prompt}\n(Your last reply was not in ${lang}. Reply again, in ${lang} only.)`,
        [...r.reasons, `The first answer was not in ${lang}, so the app asked again.`]);
    }
    const text = cleanTurn(out.text) || (state.lang === 'es' ? 'Cuéntame más, por favor.' : 'Could you tell me a little more?');
    bubble.textContent = text;
    msg.classList.remove('typing');
    const ev = log.find((e) => e.kind === 'turn' && e.status === 'done');
    chip.replaceWith(srcChip(out.source, out.ms, ev && ev.firstMs));
    state.history.push({ who: 'ai', text, stage });
    speak(text);
    state.turn++;
    if (stage === 'closing') { finish(); return; }
    $('answer').focus();
    state.askedAt = performance.now();
  } catch (err) {
    msg.remove();
    addSystem(`The interviewer could not answer (${err.message}). Press Send to try again.`);
    state.retry = true;
  } finally {
    setBusy(false);
  }
}

function addSystem(text) {
  const n = el('div', 'msg ai');
  n.append(el('div', 'bubble', text));
  $('thread').append(n);
  scrollThread();
}
function scrollThread() { const t = $('thread'); t.scrollTop = t.scrollHeight; }
function setBusy(b) {
  state.busy = b;
  $('send').disabled = b;
  $('send').textContent = b ? '…' : (state.lang === 'es' ? 'Enviar' : 'Send');
}

$('composer').addEventListener('submit', (e) => {
  e.preventDefault();
  if (state.busy || state.done) return;
  if (state.retry) { state.retry = false; nextTurn(); return; }
  const text = $('answer').value.trim();
  if (!text) { $('answer').focus(); return; }
  $('answer').value = '';
  const secs = state.askedAt ? (performance.now() - state.askedAt) / 1000 : 0;
  const metrics = answerMetrics(text, state.lang, voice.used ? secs : 0);
  voice.used = false;
  const question = [...state.history].reverse().find((m) => m.who === 'ai');
  state.history.push({ who: 'me', text, metrics });
  addAnswer(text, metrics, question ? question.text : '');
  nextTurn();
});
$('answer').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('composer').requestSubmit(); }
});

function addAnswer(text, m, question) {
  const msg = el('div', 'msg me');
  msg.append(el('div', 'bubble', text));
  const chips = el('div', 'chips');
  chips.append(el('span', `chip ${m.length === 'good' ? 'good' : 'warn'}`, `${m.words} words${m.length === 'short' ? ' · too short' : m.length === 'long' ? ' · long' : ''}`));
  chips.append(el('span', `chip ${m.fillers ? 'warn' : 'good'}`, `${m.fillers} filler${m.fillers === 1 ? '' : 's'}`));
  if (m.empathy) chips.append(el('span', 'chip good', 'Empathy phrase'));
  if (m.wpm) chips.append(el('span', 'chip', `${m.wpm} words/min`));
  const coach = el('button', 'coach-btn', 'Coach this answer');
  coach.type = 'button';
  coach.addEventListener('click', () => coachAnswer(msg, coach, question, text, m));
  chips.append(coach);
  msg.append(chips);
  $('thread').append(msg);
  scrollThread();
}

async function coachAnswer(after, btn, question, answer, metrics) {
  const r = route('coach', ctx());
  if (r.blocked) { btn.textContent = 'Coach needs the AI'; return; }
  btn.disabled = true;
  btn.textContent = 'Coaching…';
  const box = el('div', 'coach');
  const head = el('div', 'who', 'Coach');
  head.append(srcChip(null));
  box.append(head);
  after.after(box);
  try {
    const out = await runAI({ kind: 'coach', mode: r.mode, reasons: r.reasons, lang: state.lang, prompt: coachPrompt({ role: roleById(state.role), lang: state.lang, question, answer, metrics }) });
    head.lastElementChild.replaceWith(srcChip(out.source, out.ms));
    box.append(el('b', null, 'Good'), el('span', null, String(out.data.strength || '')), el('b', null, 'Try'), el('span', null, String(out.data.tip || '')));
    btn.remove();
  } catch (err) {
    box.append(el('span', null, `Coach unavailable: ${err.message}`));
    btn.disabled = false;
    btn.textContent = 'Try coaching again';
  }
}

$('end').addEventListener('click', () => {
  if (state.history.filter((m) => m.who === 'me').length < 2) { addSystem('Answer at least two questions first, so the review has something to score.'); return; }
  finish();
});
function finish() {
  state.done = true;
  setStages('done');
  window.speechSynthesis && speechSynthesis.cancel();
  $('review-out').textContent = '';
  $('quick-btn').disabled = false;
  $('deep-btn').disabled = !state.online;
  show('review');
}

// ------------------------------------------------------------- review --
const answers = () => state.history.filter((m) => m.who === 'me').map((m) => m.text);

$('quick-btn').addEventListener('click', () => runReview('quick'));
$('deep-btn').addEventListener('click', () => {
  const role = roleById(state.role);
  const { text, count } = redact(reviewPrompt({ role, country: state.country, lang: state.lang, history: state.history, quick: false }));
  $('c-removed').textContent = `${count} item${count === 1 ? '' : 's'} removed on your device`;
  $('c-bytes').textContent = `${(bytes(text) / 1024).toFixed(1)} KB of text`;
  $('c-payload').textContent = text;
  $('consent').returnValue = '';
  $('consent').showModal();
});
// Handle the two choices on click (more reliable than the dialog's close event).
$('consent').querySelectorAll('button[value]').forEach((b) => b.addEventListener('click', (e) => {
  e.preventDefault();
  $('consent').close(b.value);
  runReview(b.value === 'cloud' ? 'deep' : 'quick');
}));

async function runReview(kind) {
  const r = route(kind, ctx({ consent: kind === 'deep' }));
  const out = $('review-out');
  out.textContent = '';
  if (r.blocked) { out.append(el('p', 'form-msg', r.reasons[0])); return; }
  $('quick-btn').disabled = true;
  $('deep-btn').disabled = true;
  const wait = el('div', 'loading');
  const onDevice = r.mode === 'only_on_device' || (r.mode === 'prefer_on_device' && state.nano === 'available');
  wait.append(el('span', 'spin'), el('span', null, kind === 'deep' || !onDevice
    ? 'Gemini in the cloud is reading your interview…'
    : 'Gemini Nano is reviewing your interview on this device. On a computer without a graphics card this can take a minute…'));
  out.append(wait);
  const role = roleById(state.role);
  let prompt = reviewPrompt({ role, country: state.country, lang: state.lang, history: state.history, quick: kind === 'quick' });
  if (kind === 'deep') prompt = redact(prompt).text;
  try {
    const res = await runAI({ kind, mode: r.mode, reasons: r.reasons, lang: state.lang, prompt });
    renderReview(res, kind);
  } catch (err) {
    out.textContent = '';
    out.append(el('p', 'form-msg', `The review could not be made: ${err.message}`));
  } finally {
    $('quick-btn').disabled = false;
    $('deep-btn').disabled = !state.online;
  }
}

function renderReview(res, kind) {
  const data = res.data || {};
  const raw = Array.isArray(data.scores) ? data.scores : [];
  const scores = RUBRIC.map((name, i) => {
    const s = raw.find((x) => String(x.criterion || '').toLowerCase().startsWith(name.toLowerCase().slice(0, 6))) || raw[i] || {};
    return { criterion: name, score: Math.max(1, Math.min(5, Math.round(Number(s.score) || 1))), evidence: String(s.evidence || ''), fix: String(s.fix || '') };
  });
  const { items, dropped } = keepRealQuotes(scores, answers());
  const avg = items.reduce((a, s) => a + s.score, 0) / items.length;
  const out = $('review-out');
  out.textContent = '';
  const box = el('div', 'result');
  const head = el('div', 'result-head');
  const big = el('div', 'score-big');
  big.style.setProperty('--p', String(Math.round((avg / 5) * 100)));
  big.append(el('b', null, avg.toFixed(1)));
  const sum = el('p', null, String(data.summary || ''));
  const chip = srcChip(res.source, res.ms);
  head.append(big, sum, chip);
  box.append(head);
  const list = el('div', 'crit');
  items.forEach((s) => {
    const row = el('div', 'crit-row');
    const top = el('div', 'crit-top');
    top.append(el('span', null, s.criterion), el('span', null, `${s.score} / 5`));
    const bar = el('div', 'bar');
    const fill = el('i');
    fill.style.width = `${s.score * 20}%`;
    bar.append(fill);
    row.append(top, bar);
    if (s.evidence) {
      const q = el('p', 'quote', `“${s.evidence}”`);
      q.append(el('em', null, 'quote checked'));
      row.append(q);
    }
    if (s.fix) row.append(el('p', 'fix', s.fix));
    list.append(row);
  });
  box.append(list);
  if (dropped) box.append(el('p', 'sub', `${dropped} quote${dropped === 1 ? '' : 's'} the model wrote did not match your answers word for word, so ${dropped === 1 ? 'it was' : 'they were'} removed.`));
  if (kind === 'deep') {
    const extra = el('div', 'extra');
    const block = (title, body) => { const d = el('div'); d.append(el('h3', null, title)); d.append(body); extra.append(d); };
    if (data.best_moment) block('Your best moment', el('p', null, String(data.best_moment)));
    if (data.rewrite) block('Your weakest answer, the way a top agent would say it', el('p', null, String(data.rewrite)));
    if (Array.isArray(data.next_steps) && data.next_steps.length) {
      const ul = el('ul');
      data.next_steps.slice(0, 4).forEach((s) => ul.append(el('li', null, String(s))));
      block('Practice next', ul);
    }
    box.append(extra);
  }
  out.append(box);
  const hist = store.get(HISTORY, []);
  hist.unshift({ at: Date.now(), role: state.role, avg: Math.round(avg * 10) / 10, kind, source: res.source });
  store.set(HISTORY, hist.slice(0, 20));
}

$('again').addEventListener('click', () => show('setup'));

// --------------------------------------------------------------- voice --
// The interviewer can be read aloud with the browser's own voices (no network).
function speak(text) {
  if (!state.tts || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = state.lang === 'es' ? 'es-DO' : 'en-US';
  u.rate = 1;
  speechSynthesis.speak(u);
}

// Answers by voice only when Chrome can recognise speech ON THE DEVICE (processLocally).
// Cloud speech recognition would send the audio away, so it is not offered.
const voice = { rec: null, used: false };
async function setupVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR || typeof SR.available !== 'function') return;
  try {
    const lang = state.lang === 'es' ? 'es-US' : 'en-US';
    const a = await SR.available({ langs: [lang], processLocally: true });
    if (a !== 'available') return;
    $('mic').hidden = false;
    $('mic').addEventListener('click', () => {
      if (voice.rec) { voice.rec.stop(); return; }
      const rec = new SR();
      rec.lang = lang;
      rec.processLocally = true;
      rec.interimResults = true;
      rec.continuous = true;
      const base = $('answer').value;
      rec.onresult = (e) => {
        let t = '';
        for (const r of e.results) t += r[0].transcript;
        $('answer').value = `${base} ${t}`.trim();
      };
      rec.onend = () => { voice.rec = null; $('mic').classList.remove('on'); };
      voice.rec = rec;
      voice.used = true;
      $('mic').classList.add('on');
      rec.start();
    });
  } catch { /* no on-device speech here */ }
}

// ------------------------------------------------------------ inspector --
const fmtBytes = (n) => (n < 1024 ? `${n} B` : `${(n / 1024).toFixed(1)} KB`);
function renderInspector() {
  const t = totals();
  const all = t.device + t.cloud;
  $('st-dev').textContent = t.device;
  $('st-cloud').textContent = t.cloud;
  $('st-sent').textContent = fmtBytes(t.sent);
  $('st-devms').textContent = t.devMs ? `${(t.devMs / 1000).toFixed(1)} s to first word` : 'calls';
  $('st-cloudms').textContent = t.cloudMs ? `${(t.cloudMs / 1000).toFixed(1)} s to first word` : 'calls';
  $('split').querySelector('.s-dev').style.width = all ? `${(t.device / all) * 100}%` : '0';
  $('split').querySelector('.s-cloud').style.width = all ? `${(t.cloud / all) * 100}%` : '0';
  $('fab-n').textContent = log.length;
  const box = $('events');
  box.textContent = '';
  if (!log.length) { box.append(el('li', 'ev-empty', 'Start the interview. Each call appears here.')); return; }
  log.slice(0, 40).forEach((e) => {
    const li = el('li', `ev ${e.status}`);
    const top = el('div', 'ev-top');
    top.append(el('b', null, `#${e.id} ${KINDS[e.kind] || e.kind}`));
    top.append(e.status === 'running' ? el('span', 'src wait', 'Running…') : e.status === 'failed' ? el('span', 'src cloud', 'Failed') : el('span', `src ${e.source}`, e.source === 'device' ? 'ON DEVICE' : 'CLOUD'));
    const meta = el('div', 'ev-meta');
    meta.append(el('span', 'ev-mode', e.modeLabel || MODE_LABEL[e.mode] || ''));
    if (e.firstMs !== null) meta.append(el('span', null, `first word ${(e.firstMs / 1000).toFixed(1)} s`));
    if (e.ms !== null) meta.append(el('span', null, `total ${(e.ms / 1000).toFixed(1)} s`));
    if (e.status === 'done') meta.append(el('span', null, e.sent ? `${fmtBytes(e.sent)} sent` : '0 B sent'));
    li.append(top, meta);
    const ul = el('ul');
    (e.reasons || []).forEach((r) => ul.append(el('li', null, r)));
    if (e.error) ul.append(el('li', null, e.error));
    li.append(ul);
    box.append(li);
  });
}
onLog(renderInspector);
$('insp-fab').addEventListener('click', () => $('inspector').classList.add('open'));
$('insp-close').addEventListener('click', () => $('inspector').classList.remove('open'));

function renderRC() {
  $('rc-src').textContent = settings.source === 'remote' ? '(live values)' : '(in-app defaults)';
  $('rc-vals').textContent = `cloud model ${settings.cloudModel}, review model ${settings.reviewModel}, on-device ${settings.deviceEnabled ? 'on' : 'off'}, ${settings.maxTurns} turns.`;
}

// ---------------------------------------------------------------- theme --
$('theme-btn').addEventListener('click', () => {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark'
    || (!document.documentElement.getAttribute('data-theme') && matchMedia('(prefers-color-scheme: dark)').matches);
  const next = dark ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('callready_theme', next); } catch { /* ignore */ }
});

// ------------------------------------------------- Chrome extension link --
// The CallReady side panel frames this page and can hand over a job post the user selected.
window.addEventListener('message', (e) => {
  if (!/^chrome-extension:\/\/[a-p]{32}$/.test(e.origin)) return;
  const d = e.data;
  if (!d || d.type !== 'callready-job' || typeof d.text !== 'string') return;
  $('job').value = d.text.slice(0, 1500);
  $('job').closest('details').open = true;
  show('setup');
});
if (new URLSearchParams(location.search).get('embed') === '1') document.body.classList.add('embed');

// ----------------------------------------------------------------- boot --
renderRoles();
renderCountries();
bindSeg('[data-lang]', 'lang', () => { refreshNano(); });
bindSeg('[data-policy]', 'policy');
$('tts').checked = !!state.tts;
setNet();
renderInspector();
renderRC();
refreshNano();
setupVoice();
loadRemoteConfig().then(() => { renderRC(); refreshNano(); });
