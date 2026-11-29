# OnePeek Sidebar Chrome Extension

This is a small Manifest V3 extension that opens the official [OnePeek](https://onepeek.io/) web app in Chrome's Side Panel. It does not reimplement encryption, store secrets, add analytics, or add third-party trackers.

## Load the unpacked extension

1. Open Chrome and visit `chrome://extensions`.
2. Turn on **Developer mode**.
3. Click **Load unpacked**.
4. Select this `apps/chrome-extension` directory.
5. Pin OnePeek from Chrome's Extensions menu if you want the toolbar icon always visible.

The toolbar action opens the side panel. The keyboard shortcut is `Alt+Shift+O` on Windows/Linux and `Command+Shift+O` on macOS. Chrome lets users change the shortcut at `chrome://extensions/shortcuts`.

## What the permissions do

- `sidePanel`: opens the OnePeek panel beside the current tab.
- `activeTab`: limits the current-tab interaction to an explicit user action.
- `contextMenus`: adds **Send with OnePeek** when text is selected.
- `https://onepeek.io/*` and `https://www.onepeek.io/*`: allow the official site to load in the panel and receive the selected-text handoff.

There is no `storage`, history, tabs, cookies, scripting, or web-request permission. Selected text is held in the service worker only until the panel asks for it, then passed to the official OnePeek page and cleared.

## Side Panel and iframe behavior

The panel embeds `https://onepeek.io/?onepeek_extension=1#send`. If a future response header or browser policy prevents embedding, the panel shows a fallback with **Open in new tab** and **Try again**. The fallback timeout is seven seconds because a cross-origin iframe cannot reliably expose its internal loading error to the extension.

The extension sends selected text with `window.postMessage` after the official page has loaded. The site validates the message source and places it in the normal secret form; encryption and link creation remain the site's existing implementation.

## Secret Chat

Secret Chat is available through the embedded site's navigation and the quick link in the options page. The extension does not duplicate chat state or cryptography.

## Development notes

- Plain HTML, CSS, and JavaScript only; no build step is required.
- `background.js` is intentionally minimal and exists because Chrome requires the Side Panel action behavior and context-menu/shortcut handlers in an extension service worker.
- The icons are copied from the repository's existing OnePeek icon asset. Replace the files in `icons/` with final store artwork if the extension is published to the Chrome Web Store.
