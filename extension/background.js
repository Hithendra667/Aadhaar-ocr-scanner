chrome.action.onClicked.addListener((tab) => {
    // Inject content.js if it hasn't been injected yet
    chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js']
    }).then(() => {
        // Send toggle message
        chrome.tabs.sendMessage(tab.id, { action: 'TOGGLE_IFRAME' });
    }).catch(err => console.error("Failed to inject or send:", err));
});
