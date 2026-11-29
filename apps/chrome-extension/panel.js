const SITE_ORIGIN = 'https://onepeek.io';
const SITE_URL = `${SITE_ORIGIN}/?onepeek_extension=1#send`;
const LOAD_TIMEOUT_MS = 7000;

const frame = document.querySelector('#onepeek-frame');
const fallback = document.querySelector('#fallback');
const selectionNote = document.querySelector('#selection-note');
const refreshButton = document.querySelector('#refresh');
const retryButton = document.querySelector('#retry');

let siteLoaded = false;
let pendingSelection = '';
let loadTimer;

function showFallback() {
  frame.hidden = true;
  fallback.hidden = false;
}

function showFrame() {
  frame.hidden = false;
  fallback.hidden = true;
}

function sendSelectionToSite() {
  if (!siteLoaded || !pendingSelection || !frame.contentWindow) return;
  frame.contentWindow.postMessage({
    source: 'onepeek-chrome-extension',
    type: 'selected-text',
    text: pendingSelection,
  }, SITE_ORIGIN);
  selectionNote.textContent = 'Selected text captured — it is ready in the OnePeek secret form.';
  selectionNote.hidden = false;
  pendingSelection = '';
  window.setTimeout(() => { selectionNote.hidden = true; }, 5000);
}

function startLoad() {
  siteLoaded = false;
  showFrame();
  window.clearTimeout(loadTimer);
  loadTimer = window.setTimeout(() => {
    if (!siteLoaded) showFallback();
  }, LOAD_TIMEOUT_MS);
}

frame.addEventListener('load', () => {
  siteLoaded = true;
  window.clearTimeout(loadTimer);
  showFrame();
  sendSelectionToSite();
});

frame.addEventListener('error', showFallback);

refreshButton.addEventListener('click', () => {
  frame.src = SITE_URL;
  startLoad();
});

retryButton.addEventListener('click', () => {
  frame.src = `${SITE_ORIGIN}/?onepeek_extension=1&retry=${Date.now()}#send`;
  startLoad();
});

chrome.runtime.sendMessage({ type: 'get-pending-selection' }, response => {
  if (chrome.runtime.lastError) return;
  pendingSelection = typeof response?.text === 'string' ? response.text : '';
  sendSelectionToSite();
});

startLoad();
