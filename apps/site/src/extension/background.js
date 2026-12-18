/* global menus, chrome */
// The build supplies localized labels and public URLs. Never forward page or selection data.
const locale = chrome.i18n.getUILanguage().split(/[-_]/)[0];
const { base, shortcuts, categories } = menus[locale] ?? menus.en;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    for (const [id, title] of Object.entries(shortcuts)) {
      chrome.contextMenus.create({ id, title, contexts: ['all'] });
    }
    for (const { id: parentId, title, tools } of categories) {
      chrome.contextMenus.create({ id: parentId, title, contexts: ['all'] });
      for (const [id, label] of Object.entries(tools)) {
        chrome.contextMenus.create({ id, parentId, title: label, contexts: ['all'] });
      }
    }
  });
});

chrome.contextMenus.onClicked.addListener(({ menuItemId }) => {
  if (Object.hasOwn(shortcuts, menuItemId) || categories.some(({ tools }) => Object.hasOwn(tools, menuItemId))) {
    chrome.tabs.create({ url: `${base}${menuItemId}/` });
  }
});
chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: `${base}desktop/` }));
