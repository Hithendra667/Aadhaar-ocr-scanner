(() => {
    // Avoid double injection if the script runs multiple times
    if (window.hasInjectedManoramaAadhaarOverlay) return;
    window.hasInjectedManoramaAadhaarOverlay = true;

    let iframeDiv = null;

    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        if (request.action === 'TOGGLE_IFRAME') {
            if (iframeDiv) {
                iframeDiv.remove();
                iframeDiv = null;
            } else {
                iframeDiv = document.createElement('div');
                iframeDiv.id = 'manorama-aadhaar-overlay-container';
                iframeDiv.style.position = 'fixed';
                iframeDiv.style.top = '20px';
                iframeDiv.style.right = '20px';
                iframeDiv.style.width = '450px';
                iframeDiv.style.height = '85vh';
                iframeDiv.style.minHeight = '650px';
                iframeDiv.style.zIndex = '2147483647';
                iframeDiv.style.boxShadow = '0 10px 40px rgba(0,0,0,0.2)';
                iframeDiv.style.borderRadius = '16px';
                iframeDiv.style.overflow = 'hidden';
                iframeDiv.style.backgroundColor = '#fff';
                iframeDiv.style.border = '1px solid #E5E7EB';

                const iframe = document.createElement('iframe');
                iframe.src = chrome.runtime.getURL('popup.html');
                iframe.style.width = '100%';
                iframe.style.height = '100%';
                iframe.style.border = 'none';
                iframe.allow = "clipboard-read; clipboard-write";

                iframeDiv.appendChild(iframe);
                document.body.appendChild(iframeDiv);
            }
            if (sendResponse) sendResponse({ status: "toggled" });
        }
        return true;
    });

    // Listen for close message from the iframe
    window.addEventListener('message', (event) => {
        if (event.data === 'CLOSE_AADHAAR_IFRAME' && iframeDiv) {
            iframeDiv.remove();
            iframeDiv = null;
        }
    });
})();
