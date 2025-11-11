// ScreenShotta 2.0.1 — Scroll & Stitch (no 'tabs' permission)
const JOBS = new Map();

chrome.action.onClicked.addListener(startJob);
chrome.commands.onCommand.addListener(cmd => {
  if (cmd === "capture-fullpage") {
    chrome.tabs.query({ active: true, currentWindow: true }, tabs => tabs[0] && startJob(tabs[0]));
  }
});

async function startJob(tab) {
  if (!tab?.id) return;
  JOBS.set(tab.id, {});
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] }).catch(() => {});
  chrome.tabs.sendMessage(tab.id, { type: "SS_BEGIN" });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!sender.tab?.id) return;
  const tabId = sender.tab.id;

  (async () => {
    if (msg.type === "SS_INIT") {
      const { totalW, totalH, viewH, dpr } = msg.payload;
      const W = Math.ceil(totalW * dpr);
      const H = Math.ceil(totalH * dpr);
      const canvas = new OffscreenCanvas(W, H);
      const ctx = canvas.getContext("2d");
      JOBS.set(tabId, { canvas, ctx, dpr });
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === "SS_CAPTURE") {
      const dataUrl = await chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: "png" });
      const blob = await (await fetch(dataUrl)).blob();
      const bmp = await createImageBitmap(blob);
      const y = Math.round(msg.payload.scrollY * (JOBS.get(tabId).dpr || 1));
      JOBS.get(tabId).ctx.drawImage(bmp, 0, y);
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === "SS_DONE") {
      const { canvas } = JOBS.get(tabId);
      const blob = await canvas.convertToBlob({ type: "image/png" });
      const reader = new FileReader();
      const p = new Promise(r => reader.onloadend = () => r(reader.result));
      reader.readAsDataURL(blob);
      const dataUrl = await p;
      const stamp = new Date().toISOString().replace(/[:T]/g,"-").split(".")[0];
      const filename = `ScreenShotta-${stamp}.png`;
      await chrome.downloads.download({ url: dataUrl, filename, saveAs: false });
      JOBS.delete(tabId);
      sendResponse({ ok: true });
      return;
    }

    if (msg.type === "SS_ABORT") {
      JOBS.delete(tabId);
      sendResponse({ ok: true });
      return;
    }
  })();
  return true;
});
