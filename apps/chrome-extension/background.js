const CONTEXT_MENU_ID = 'onepeek-send-selection';

// Kept in memory so selected text never gets persisted by the extension.
let pendingSelection = '';

async function enableActionOpensSidePanel() {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  } catch {
    // Older Chrome builds can still open the panel through the command/menu path.
  }
}

async function createContextMenu() {
  try {
    await chrome.contextMenus.removeAll();
    chrome.contextMenus.create({
      id: CONTEXT_MENU_ID,
      title: 'Send with OnePeek',
      contexts: ['selection'],
    });
  } catch {
    // Context menus are an enhancement; the toolbar action remains available.
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void enableActionOpensSidePanel();
  void createContextMenu();
});

chrome.runtime.onStartup.addListener(() => {
  void enableActionOpensSidePanel();
});

async function openPanelForWindow(windowId) {
  if (typeof windowId !== 'number') return;
  try {
    await chrome.sidePanel.open({ windowId });
  } catch {
    // The action path is still available if Chrome rejects a non-gesture call.
  }
}

chrome.commands.onCommand.addListener(command => {
  if (command !== 'open-onepeek-side-panel') return;
  chrome.windows.getCurrent(window => {
    void openPanelForWindow(window?.id);
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  pendingSelection = (info.selectionText || '').slice(0, 50000);
  void openPanelForWindow(tab?.windowId);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'get-pending-selection') return;
  const text = pendingSelection;
  pendingSelection = '';
  sendResponse({ text });
});
