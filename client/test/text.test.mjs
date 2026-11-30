// On-device text helpers: redaction before the cloud, answer metrics, quote checking.
import test from 'node:test';
import assert from 'node:assert/strict';
import { redact, answerMetrics, keepRealQuotes } from '../src/text.js';

test('redact removes names, emails, phones and Dominican cédula numbers', () => {
  const { text, count } = redact('Hi, my name is Carlos Pérez. Email carlos@mail.com, call 809-555-1234, cédula 001-1234567-8.');
  assert.ok(!/Carlos|carlos@|555|1234567/.test(text), text);
  assert.equal(count, 4);
  assert.match(redact('Me llamo Ana María y soy de Santiago').text, /Me llamo \[NAME\]/);
});
test('redact leaves normal answers alone', () => {
  const s = 'I listened to the customer and offered a 20 dollar discount for 12 months.';
  assert.deepEqual(redact(s), { text: s, count: 0 });
});
test('answer metrics count fillers and spot empathy', () => {
  const m = answerMetrics('Um, I understand, and like, I am sorry. Let me check your account.', 'en');
  assert.equal(m.fillers, 2);
  assert.equal(m.empathy, true);
  assert.equal(answerMetrics('Eh, este, bueno, entiendo.', 'es').fillers, 3);
  assert.equal(answerMetrics('Yes.', 'en').length, 'short');
});
test('only quotes that really appear in the answers survive', () => {
  const answers = ['I stayed calm and called the embassy with her.'];
  const { items, dropped } = keepRealQuotes([
    { criterion: 'a', evidence: 'called the embassy with her' },
    { criterion: 'b', evidence: 'I have ten years of experience' },
    { criterion: 'c', evidence: '“I stayed calm”' },
  ], answers);
  assert.equal(items[0].evidence, 'called the embassy with her');
  assert.equal(items[1].evidence, '');
  assert.equal(items[2].evidence, '“I stayed calm”');
  assert.equal(dropped, 1);
});
test('property: a quote cut from the answers always survives, a changed one never does', () => {
  const answer = 'Thank you for calling. I understand the bill went up, let me check the account and fix it today.';
  for (let i = 0; i < 300; i++) {
    const a = Math.floor(Math.random() * (answer.length - 10));
    const b = a + 6 + Math.floor(Math.random() * (answer.length - a - 6));
    const q = answer.slice(a, b).trim();
    if (q.length < 4) continue;
    assert.equal(keepRealQuotes([{ evidence: q }], [answer]).dropped, 0, q);
    assert.equal(keepRealQuotes([{ evidence: `${q} zebra` }], [answer]).dropped, 1);
  }
});

test('wrong-script check catches a reply in another language', async () => {
  const { wrongScript } = await import('../src/interview.js');
  assert.equal(wrongScript('四十美元涨幅太大了'), true);
  assert.equal(wrongScript('My bill went up 40 dollars. ¡Qué barbaridad! Señora Pérez'), false);
});
