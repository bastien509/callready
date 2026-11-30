// CallReady demo timeline. window.render(t) draws the frame at time t (seconds) and resolves once every video is seeked.
// Deterministic: render.py screenshots each frame at 30 fps. Footage = real recordings of the live site (px/flow.mp4)
// and real screenshots from Chrome with Gemini Nano (shots/*.jpg).
(() => {
  const $ = (id) => document.getElementById(id);
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const p = (t, a, b) => clamp((t - a) / (b - a));
  const E = {
    out: (x) => 1 - Math.pow(1 - x, 3),
    inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
    back: (x) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); },
  };
  const lerp = (a, b, x) => a + (b - a) * x;
  const set = (el, st) => { if (typeof el === 'string') el = $(el); if (el) Object.assign(el.style, st); };
  const rise = (el, t, a, d = 0.7, dy = 40) => { const x = E.out(p(t, a, a + d)); set(el, { opacity: x, transform: `translateY(${(1 - x) * dy}px)` }); return x; };
  const pop = (el, t, a, d = 0.5) => { const x = E.back(p(t, a, a + d)); set(el, { opacity: p(t, a, a + 0.2), transform: `scale(${0.6 + 0.4 * x})` }); };
  const pending = [];
  const seek = (id, time) => {
    const v = $(id); if (!v) return;
    const target = Math.max(0, Math.min(time, (v.duration || 1e9) - 0.04));
    if (Math.abs(v.currentTime - target) < 0.001 && v.readyState >= 2) return;
    pending.push(new Promise((res) => { const done = () => { v.removeEventListener('seeked', done); res(); }; v.addEventListener('seeked', done); v.currentTime = target; setTimeout(res, 4000); }));
  };
  // piecewise map: [[t, src], ...] linear inside each segment, holds outside
  const map = (lt, pts) => {
    if (lt <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [ta, sa] = pts[i - 1]; const [tb, sb] = pts[i];
      if (lt <= tb) return lerp(sa, sb, (lt - ta) / (tb - ta));
    }
    return pts[pts.length - 1][1];
  };
  const M = window.MARKS || {}; // footage marks (seconds in px/flow.mp4), injected by marks.js

  // narration starts (seconds) and durations, from voice/*.mp3
  const VO = [
    ['v1', 0.8, 12.93, 'Every week in Santo Domingo, young people line up for call center jobs. | María is one of them. Her English is good. | But the interview, and the mock call that comes with it, make her freeze.'],
    ['v2', 14.6, 13.64, 'Practicing with a real person is hard to find. | And recording your nervous answers for a cloud chatbot doesn\'t feel safe. | I work in a call center, and I see this every hiring week. So we built CallReady.'],
    ['v3', 29.4, 18.44, 'María picks the job: customer service, tech support, sales, or hotel reservations in Punta Cana. | She chooses where the AI runs. | Then the recruiter, Ms. Reyes, asks real questions, | and every answer gets instant checks for length, filler words and empathy.'],
    ['v4', 49.0, 16.51, 'In Chrome with Gemini Nano, the whole interview runs on María\'s own laptop. | The Hybrid inspector shows every call: the mode we asked for, where it really ran, | the time to the first word, and zero bytes sent. No signal? Practice keeps going.'],
    ['v5', 66.6, 11.31, 'Then Ms. Reyes becomes Linda, a customer whose bill went up forty dollars. | Linda pushes back like a real caller, so María learns to stay calm and fix the problem.'],
    ['v6', 79.2, 14.29, 'On an older laptop without Gemini Nano, the same code asks for prefer on device, | and the Firebase AI Logic SDK falls back to Gemini in the cloud, protected by App Check. | Nobody is left out.'],
    ['v7', 94.8, 15.65, 'For the deep review, CallReady first shows exactly what will be sent, | with names and numbers removed on the device. | A larger Gemini model scores five call center skills, | and every quote is checked, word for word, against her own answers.'],
    ['v8', 111.8, 19.33, 'Firebase AI Logic for hybrid inference, App Check on every cloud call, | Remote Config for the models and a kill switch, | and a Chrome extension that turns any job post into a practice interview. | CallReady. Practice the interview, nail the mock call. Free, at petiht.com/ensayo.'],
  ];
  window.VO = VO;
  const END = 134;
  const S = { s1: [0, 14.6], s2: [14.2, 29.4], s3: [29.0, 49.0], s4: [48.6, 66.4], s5: [66.0, 79.0], s6: [78.6, 94.6], s7: [94.2, 111.6], s8: [111.2, END] };
  const FADE = 0.5;

  const scenes = {
    s1(t) {
      rise('s1k', t, 0.3); rise('s1t', t, 0.6, 0.9, 60); rise('s1s', t, 1.4, 0.8, 30);
      rise('maria', t, 3.2, 0.8, 60);
      ['m1', 'm2', 'm3'].forEach((id, i) => rise(id, t, 5.0 + i * 1.6, 0.6, 20));
      const shake = t > 9.8 && t < 10.6 ? Math.sin(t * 60) * 6 * (1 - p(t, 9.8, 10.6)) : 0;
      set('m3', { marginLeft: `${shake}px` });
    },
    s2(t) {
      const l = 14.6;
      rise('s2k', t, l + 0.2); rise('w1', t, l + 0.6, 0.8, 60); rise('w2', t, l + 3.4, 0.8, 60);
      const go = E.inOut(p(t, l + 9.6, l + 10.6));
      set('w1', { opacity: (1 - go) * p(t, l + 0.6, l + 1.4) }); set('w2', { opacity: (1 - go) * p(t, l + 3.4, l + 4.2) });
      set('s2k', { opacity: 1 - go });
      const lg = E.back(p(t, l + 10.4, l + 11.2));
      set('logo', { opacity: p(t, l + 10.4, l + 10.8), transform: `translateY(${-330 * E.out(p(t, l + 10.4, l + 11.2))}px) scale(${0.6 + 0.4 * lg})` });
      rise('logosub', t, l + 11.4, 0.7, 20);
    },
    s3(t) {
      const l = 29.0;
      set('f3', { transform: `scale(${lerp(0.96, 1, E.out(p(t, l, l + 1.2)))})` });
      // setup → start → first answers, sped up and labeled in the footage map
      seek('v3', map(t - l, [[0, M.setup], [5.5, M.setup + 3.2], [6.5, M.start - 0.3], [11.5, M.a1 + 0.5], [20, M.a2 + 4]]));
      pop('c3a', t, l + 1.5); set('c3a', { opacity: Math.min(p(t, l + 1.5, l + 1.7), 1 - p(t, l + 6.5, l + 7)) });
      pop('c3b', t, l + 12.5);
    },
    s4(t) {
      const l = 48.6;
      const sw = E.inOut(p(t, l + 6.2, l + 7.0));
      set('f4a', { opacity: 1 - sw, transform: `scale(${lerp(1, 1.04, p(t, l, l + 7))})` });
      set('f4b', { opacity: sw, transform: `scale(${lerp(1, 1.03, p(t, l + 7, l + 17.8))})` });
      set('r4a', { opacity: p(t, l + 2.4, l + 2.8) * (1 - sw) });
      set('r4b', { opacity: p(t, l + 8.2, l + 8.6) });
      pop('c4', t, l + 9.6);
      rise('h4', t, l + 0.6, 0.6, 10);
    },
    s5(t) {
      const l = 66.0;
      seek('v5', map(t - l, [[0, M.a3 + 0.5], [13, M.a5 + 3]]));
      pop('c5', t, l + 1.2);
    },
    s6(t) {
      const l = 78.6;
      seek('v6', map(t - l, [[0, M.a4 + 1], [16, M.a5 + 5]]));
      rise('code6', t, l + 4.5, 0.8, 50);
      pop('t6', t, l + 2.0);
    },
    s7(t) {
      const l = 94.2;
      seek('v7', map(t - l, [[0, M.consent - 0.4], [5.5, M.consent + 0.7], [6.5, M.deep_start + 1.5], [9, M.deep_done - 0.5], [17.4, M.end]]));
      pop('c7a', t, l + 1.0); set('c7a', { opacity: Math.min(p(t, l + 1, l + 1.2), 1 - p(t, l + 7.5, l + 8)) });
      pop('c7b', t, l + 11.0);
    },
    s8(t) {
      const l = 111.2;
      rise('s8k', t, l + 0.3); ['b1', 'b2', 'b3'].forEach((id, i) => rise(id, t, l + 0.6 + i * 2.6, 0.7, 50));
      rise('b4', t, l + 8.2, 0.8, 50);
      const out = E.inOut(p(t, l + 12.6, l + 13.6));
      ['s8k', 'b1', 'b2', 'b3', 'b4'].forEach((id) => { const el = $(id); el.style.opacity = Math.min(Number(el.style.opacity || 0), 1 - out); });
      const e = E.back(p(t, l + 13.4, l + 14.3));
      set('end', { opacity: p(t, l + 13.4, l + 13.8), transform: `scale(${0.85 + 0.15 * e})` });
    },
  };

  const CUES = [];
  VO.forEach(([, start, dur, text]) => {
    const parts = text.split('|').map((s) => s.trim());
    const total = parts.reduce((n, s) => n + s.length, 0);
    let at = start;
    parts.forEach((s) => { const d = (dur * s.length) / total; CUES.push([at, at + d, s]); at += d; });
  });
  window.CUES = CUES;
  const CH = [[0, 29.4], [29.4, 79.2], [79.2, 111.8], [111.8, END]];

  window.render = async (t) => {
    pending.length = 0;
    for (const [id, [a, b]] of Object.entries(S)) {
      const el = $(id);
      if (t < a || t > b) { el.style.opacity = 0; el.style.visibility = 'hidden'; continue; }
      el.style.visibility = 'visible';
      el.style.opacity = a === 0 ? 1 - p(t, b - FADE, b) : Math.min(p(t, a, a + FADE), 1 - p(t, b - FADE, b));
      scenes[id](t);
    }
    const cue = CUES.find(([a, b]) => t >= a && t < b);
    const cap = $('cap');
    if (cue) { cap.textContent = cue[2]; cap.style.opacity = Math.min(1, p(t, cue[0], cue[0] + 0.15), 1 - p(t, cue[1] - 0.1, cue[1])); } else cap.style.opacity = 0;
    set('chapters', { opacity: clamp(p(t, 1, 2)) * (1 - p(t, END - 6, END - 5)) });
    document.querySelectorAll('#chapters .tr i').forEach((bar, i) => { bar.style.width = `${p(t, CH[i][0], CH[i][1]) * 100}%`; });
    set('fade', { opacity: p(t, END - 1.2, END) });
    await Promise.all(pending);
    return true;
  };
  window.ready = async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('video')].map((v) => (v.readyState >= 1 ? 0 : new Promise((r) => { v.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 8000); }))));
    return true;
  };
})();
