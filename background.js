chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionIconClick: true });
});

chrome.contextMenus.create({
  id: "addToGraph",
  title: "Add to Knowledge Graph",
  contexts: ["selection", "link", "image"]
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "addToGraph") {
    const content = info.selectionText || info.linkUrl || info.srcUrl;
    chrome.runtime.sendMessage({ action: "dropped_content", payload: content });
  }
});
