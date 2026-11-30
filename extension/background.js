// CallReady extension: the toolbar button opens the side panel; right-click on selected text
// ("Practice this job with CallReady") hands that job post to the panel.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'callready-job', title: 'Practice this job with CallReady', contexts: ['selection'] });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'callready-job') return;
  const text = String(info.selectionText || '').slice(0, 1500);
  // Open first: sidePanel.open must run in direct response to the click.
  chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  await chrome.storage.session.set({ job: text, at: Date.now() });
});
