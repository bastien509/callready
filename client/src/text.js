// Text helpers that run on the device: redaction before the cloud, instant answer metrics,
// and the check that review quotes really come from the candidate's answers.

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const PHONE = /(?:\+?\d[\s().-]?){7,}\d/g;
const CEDULA = /\b\d{3}-?\d{7}-?\d\b/g; // Dominican cédula
const CARD = /\b(?:\d[ -]?){13,19}\b/g;
const NAME_INTRO = /\b(my name is|i am called|i'm called|me llamo|mi nombre es|soy)\s+([A-ZÁÉÍÓÚÑ][\p{L}'-]+(?:\s+[A-ZÁÉÍÓÚÑ][\p{L}'-]+){0,2})/giu;

/** Removes personal details. Returns { text, count }. */
export function redact(input) {
  let count = 0;
  const hit = (tag) => () => { count++; return tag; };
  let text = String(input || '')
    .replace(EMAIL, hit('[EMAIL]'))
    .replace(CEDULA, hit('[ID]'))
    .replace(CARD, hit('[NUMBER]'))
    .replace(PHONE, hit('[PHONE]'))
    .replace(NAME_INTRO, (m, lead) => { count++; return `${lead} [NAME]`; });
  return { text, count };
}

const FILLERS = {
  // "like" only counts when it is a pause word ("like, ..."), not in "I like helping people".
  en: ['um', 'uh', 'erm', 'you know', 'i mean', 'basically', 'kind of', 'sort of'],
  es: ['eh', 'este', 'o sea', 'pues', 'bueno', 'digamos', 'tipo', 'como que'],
};
const EMPATHY = /\b(i understand|i'm sorry|i am sorry|i apologi[sz]e|thank you for (calling|your patience|waiting)|i can help|let me (help|check|fix)|entiendo|lo siento|disculpe|gracias por (llamar|su paciencia)|con gusto|le ayudo)\b/i;

/** Instant, rule-based metrics for one answer. Runs in microseconds, no AI. */
export function answerMetrics(answer, lang = 'en', seconds = 0) {
  const text = String(answer || '').trim();
  const lower = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}\s']/gu, ' ')} `;
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const fillers = (FILLERS[lang] || FILLERS.en).reduce((n, f) => n + (lower.split(` ${f} `).length - 1), 0)
    + (lang === 'es' ? 0 : (text.match(/\blike,/gi) || []).length);
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim()).length || (words ? 1 : 0);
  const wpm = seconds > 2 ? Math.round((words / seconds) * 60) : null;
  return {
    words,
    fillers,
    avgSentence: sentences ? Math.round(words / sentences) : 0,
    empathy: EMPATHY.test(text),
    wpm,
    length: words < 12 ? 'short' : words > 140 ? 'long' : 'good',
  };
}

const norm = (s) => String(s || '').toLowerCase().replace(/[“”"']/g, '').replace(/\s+/g, ' ').trim();

/** Keeps only evidence quotes that really appear in the candidate's answers. */
export function keepRealQuotes(items, answers) {
  const hay = norm(answers.join(' \n '));
  let dropped = 0;
  const kept = (items || []).map((it) => {
    const q = norm(it.evidence);
    if (q && q.length >= 4 && hay.includes(q)) return it;
    if (it.evidence) dropped++;
    return { ...it, evidence: '' };
  });
  return { items: kept, dropped };
}

export const bytes = (s) => new TextEncoder().encode(String(s || '')).length;
