// Frames the hosted CallReady app (petiht.com/ensayo), so the extension and the website run the
// same Firebase AI Logic code and App Check. A job post picked from the right-click menu is sent
// to the app with postMessage, only to the petiht.com origin.
const ORIGIN = 'https://petiht.com';
const frame = document.getElementById('app');
let ready = false;

async function sendJob() {
  const { job, at } = await chrome.storage.session.get(['job', 'at']);
  if (!job || !ready) return;
  frame.contentWindow.postMessage({ type: 'callready-job', text: job }, ORIGIN);
  await chrome.storage.session.remove(['job', 'at']);
}
frame.addEventListener('load', () => { ready = true; setTimeout(sendJob, 600); });
chrome.storage.onChanged.addListener((changes, area) => { if (area === 'session' && changes.job && changes.job.newValue) sendJob(); });
