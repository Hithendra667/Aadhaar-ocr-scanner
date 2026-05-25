document.addEventListener('DOMContentLoaded', () => {
    const closeBtn = document.getElementById('closeIframeBtn');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            window.parent.postMessage('CLOSE_AADHAAR_IFRAME', '*');
        });
    }

    const imageUpload = document.getElementById('imageUpload');
    const fileName = document.getElementById('fileName');
    const processBtn = document.getElementById('processBtn');
    const loading = document.getElementById('loading');
    const results = document.getElementById('results');
    const errorMsg = document.getElementById('errorMsg');
    const autoFillStatus = document.getElementById('autoFillStatus');
    
    // Cropper elements
    const cropperContainer = document.getElementById('cropperContainer');
    const sourceImage = document.getElementById('sourceImage');
    const cropOverlay = document.getElementById('cropOverlay');
    const ctx = cropOverlay.getContext('2d');

    let selectedFile = null;
    let cropRect = null;
    let startX = 0, startY = 0;
    let isDragging = false;

    // Wait a tick for DOM to calculate client width/height after removing hidden
    sourceImage.onload = () => {
        setTimeout(() => {
            cropOverlay.width = sourceImage.clientWidth;
            cropOverlay.height = sourceImage.clientHeight;
            cropOverlay.style.width = sourceImage.clientWidth + 'px';
            cropOverlay.style.height = sourceImage.clientHeight + 'px';
            cropRect = null; // start fresh
            drawOverlay();
        }, 50);
    };

    function drawOverlay() {
        if(!cropOverlay.width || !cropOverlay.height) return;
        ctx.clearRect(0, 0, cropOverlay.width, cropOverlay.height);
        // Dimmed background
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(0, 0, cropOverlay.width, cropOverlay.height);

        if (cropRect && cropRect.w > 0 && cropRect.h > 0) {
            // Cutout
            ctx.clearRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
            
            // Border wrapper
            ctx.strokeStyle = '#4F46E5';
            ctx.lineWidth = 2;
            ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
            
            // Handles
            ctx.fillStyle = '#4F46E5';
            const s = 6;
            ctx.fillRect(cropRect.x - s/2, cropRect.y - s/2, s, s);
            ctx.fillRect(cropRect.x + cropRect.w - s/2, cropRect.y - s/2, s, s);
            ctx.fillRect(cropRect.x - s/2, cropRect.y + cropRect.h - s/2, s, s);
            ctx.fillRect(cropRect.x + cropRect.w - s/2, cropRect.y + cropRect.h - s/2, s, s);
        }
    }

    const startCrop = (x, y) => {
        isDragging = true;
        startX = x;
        startY = y;
        cropRect = { x, y, w: 0, h: 0 };
    };

    const moveCrop = (x, y) => {
        if (!isDragging) return;
        cropRect.x = Math.min(x, startX);
        cropRect.y = Math.min(y, startY);
        cropRect.w = Math.abs(x - startX);
        cropRect.h = Math.abs(y - startY);
        drawOverlay();
        
        // Require a tiny meaningful crop area before allowing submission
        processBtn.disabled = !(cropRect.w > 15 && cropRect.h > 15);
    };

    const endCrop = () => { isDragging = false; };

    const getMousePos = (e) => {
        const rect = cropOverlay.getBoundingClientRect();
        let clientX = e.clientX;
        let clientY = e.clientY;
        if (e.touches && e.touches.length > 0) {
            clientX = e.touches[0].clientX;
            clientY = e.touches[0].clientY;
        }
        return {
            x: clientX - rect.left,
            y: clientY - rect.top
        };
    };

    cropOverlay.addEventListener('mousedown', (e) => { startCrop(getMousePos(e).x, getMousePos(e).y); });
    cropOverlay.addEventListener('mousemove', (e) => { moveCrop(getMousePos(e).x, getMousePos(e).y); });
    cropOverlay.addEventListener('mouseup', endCrop);
    cropOverlay.addEventListener('mouseleave', endCrop);

    cropOverlay.addEventListener('touchstart', (e) => { e.preventDefault(); startCrop(getMousePos(e).x, getMousePos(e).y); }, {passive: false});
    cropOverlay.addEventListener('touchmove', (e) => { e.preventDefault(); moveCrop(getMousePos(e).x, getMousePos(e).y); }, {passive: false});
    cropOverlay.addEventListener('touchend', endCrop);


    const handleFile = async (file) => {
        try {
            selectedFile = file;

            // Clear previous form data from the active tab seamlessly
            chrome.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
                if (tab && !tab.url.startsWith('chrome://')) {
                    chrome.scripting.executeScript({
                        target: { tabId: tab.id },
                        func: () => {
                            const clearFields = (selectors) => {
                                for (const selector of selectors) {
                                    const el = document.querySelector(selector);
                                    if (el) {
                                        el.value = '';
                                        el.dispatchEvent(new Event('input', { bubbles: true }));
                                        el.dispatchEvent(new Event('change', { bubbles: true }));
                                        el.style.backgroundColor = '';
                                    }
                                }
                            };
                            clearFields(['#patientName', '#name', 'input[name="patientName"]', 'input[name="name"]', 'input[placeholder*="Name" i]']);
                            clearFields(['#dob', '#dateOfBirth', '#patientDob', 'input[name="dob"]', 'input[name="dateOfBirth"]', 'input[placeholder*="DOB" i]', 'input[placeholder*="Date" i]']);
                            clearFields(['#gender', '#sex', '#patientGender', 'select[name="gender"]', 'input[name="gender"]', 'input[placeholder*="Gender" i]']);
                            clearFields(['#aadhaar', '#aadhaarNumber', '#adhar', 'input[name="aadhaar"]', 'input[name="aadhaarNumber"]', 'input[placeholder*="Aadhaar" i]']);
                            clearFields(['#address', '#patientAddress', 'textarea[name="address"]', 'input[name="address"]', 'textarea[placeholder*="Address" i]', 'input[placeholder*="Address" i]']);
                        }
                    }).catch(e => console.log("Clear fields failed:", e));
                }
            });
            
            let dispName = selectedFile.name;
            if (dispName.length > 25) {
                dispName = dispName.substring(0, 12) + "..." + dispName.substring(dispName.length - 8);
            }
            fileName.textContent = dispName;
            
            processBtn.disabled = true; 
            if (results) results.classList.add('hidden');
            if (errorMsg) errorMsg.classList.add('hidden');
            if (cropperContainer) cropperContainer.classList.add('hidden'); // Keep hidden during verification
            
            // Show verification state in loading indicator
            if (loading) {
                loading.classList.remove('hidden');
                const loadingText = loading.querySelector('p');
                if (loadingText) loadingText.textContent = "Verifying Aadhaar card authenticity...";
            }

            // Post entire file to backend for layout validation
            const formData = new FormData();
            formData.append("file", selectedFile);

            const response = await fetch("http://127.0.0.1:8000/validate", {
                method: "POST",
                body: formData
            });

            if (loading) loading.classList.add('hidden');

            if (!response.ok) {
                throw new Error("Unable to connect to validation server.");
            }

            const valResult = await response.json();
            console.log("Aadhaar Validation Result:", valResult);

            if (!valResult.is_valid) {
                // Reject invalid documents
                if (errorMsg) {
                    errorMsg.innerHTML = `⚠️ <b>Validation Failed:</b> This document does not appear to be a valid Aadhaar card. <br><br><small>Score: <b>${valResult.score}/50</b>. Reason: ${valResult.reason}</small>`;
                    errorMsg.classList.remove('hidden');
                }
                selectedFile = null;
                fileName.textContent = "No file chosen";
                return;
            }

            // Document accepted! Reveal cropper and load file
            if (cropperContainer) cropperContainer.classList.remove('hidden');
            
            const reader = new FileReader();
            reader.onload = (event) => {
                sourceImage.src = event.target.result;
                if (autoFillStatus) {
                    autoFillStatus.textContent = 'Aadhaar verified! Please draw the crop boundary to extract.';
                    autoFillStatus.className = 'status-msg success';
                }
            };
            reader.onerror = () => {
                if (errorMsg) {
                    errorMsg.textContent = "Error reading file!";
                    errorMsg.classList.remove('hidden');
                }
            };
            reader.readAsDataURL(selectedFile);
        } catch (err) {
            console.error(err);
            if (loading) loading.classList.add('hidden');
            if (errorMsg) {
                errorMsg.textContent = "Verification Error: " + err.message;
                errorMsg.classList.remove('hidden');
            }
            selectedFile = null;
            fileName.textContent = "No file chosen";
        }
    };

    imageUpload.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            handleFile(e.target.files[0]);
        }
    });

    const dropZone = document.querySelector('.upload-section');
    
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
        }, false);
    });

    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => {
            dropZone.style.borderColor = '#4F46E5';
            dropZone.style.background = '#EEF2FF';
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => {
            dropZone.style.borderColor = '';
            dropZone.style.background = '';
        }, false);
    });

    dropZone.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files && files.length > 0) {
            handleFile(files[0]);
        }
    });

    processBtn.addEventListener('click', async () => {
        if (!selectedFile || !cropRect || cropRect.w < 15) return;

        errorMsg.classList.add('hidden');
        results.classList.add('hidden');
        loading.classList.remove('hidden');
        processBtn.disabled = true;

        try {
            // Transform visually cropped canvas dimensions to literal image dimensions
            const scaleX = sourceImage.naturalWidth / sourceImage.clientWidth;
            const scaleY = sourceImage.naturalHeight / sourceImage.clientHeight;

            const finalCanvas = document.createElement('canvas');
            finalCanvas.width = cropRect.w * scaleX;
            finalCanvas.height = cropRect.h * scaleY;
            const finalCtx = finalCanvas.getContext('2d');

            finalCtx.drawImage(
                sourceImage,
                cropRect.x * scaleX, cropRect.y * scaleY,
                cropRect.w * scaleX, cropRect.h * scaleY,
                0, 0,
                finalCanvas.width, finalCanvas.height
            );

            // Fetch Blob from Canvas
            const blob = await new Promise(resolve => finalCanvas.toBlob(resolve, 'image/jpeg', 0.95));
            if (!blob) throw new Error("Failed to process cropped bounds.");

            const formData = new FormData();
            formData.append('file', blob, 'cropped.jpg');

            const response = await fetch('http://127.0.0.1:8000/ocr', {
                method: 'POST',
                body: formData
            });

            if (!response.ok) {
                throw new Error(`Server returned status ${response.status}`);
            }

            const extractedData = await response.json();
            
            document.getElementById('resName').textContent = extractedData.name || 'N/A';
            document.getElementById('resDob').textContent = extractedData.dob || 'N/A';
            document.getElementById('resGender').textContent = extractedData.gender || 'N/A';
            document.getElementById('resAadhaar').textContent = extractedData.aadhaar || 'N/A';
            document.getElementById('resAddress').textContent = extractedData.address || 'N/A';

            loading.classList.add('hidden');
            results.classList.remove('hidden');

            results.style.opacity = 0;
            setTimeout(() => {
                results.style.transition = 'opacity 0.4s ease';
                results.style.opacity = 1;
            }, 50);

            // AUTO-FILL LOGIC
            autoFillStatus.textContent = "Injecting data into page...";
            autoFillStatus.className = 'status-msg pending';

            const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
            if (!tab) throw new Error("Active tab not found.");

            if (tab.url && tab.url.startsWith('file://')) {
                autoFillStatus.innerHTML = `⚠️ Ensure <b>"Allow access to file URLs"</b> is enabled in <a href="#" id="extSettingsLink">extension settings</a>, or autofill will be blocked by Chrome!`;
                autoFillStatus.className = 'status-msg error';
                
                const link = document.getElementById('extSettingsLink');
                if (link) {
                    link.addEventListener('click', (e) => {
                        e.preventDefault();
                        chrome.tabs.create({ url: "chrome://extensions/?id=" + chrome.runtime.id });
                    });
                }
            }

            const injectionResults = await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: (data) => {
                    const fillField = (selectors, value) => {
                        if (!value || value === 'N/A') return false;
                        for (const selector of selectors) {
                            const el = document.querySelector(selector);
                            if (el) {
                                if (el.tagName === 'SELECT') {
                                    const valLower = value.toLowerCase();
                                    let matchedVal = null;
                                    for (let option of el.options) {
                                        const optVal = option.value.toLowerCase();
                                        const optText = option.text.toLowerCase();
                                        if (optVal === valLower || optText === valLower) {
                                            matchedVal = option.value;
                                            break;
                                        }
                                    }
                                    if (!matchedVal) {
                                        for (let option of el.options) {
                                            const optVal = option.value.toLowerCase();
                                            const optText = option.text.toLowerCase();
                                            if (optVal.startsWith(valLower[0]) || optText.startsWith(valLower[0])) {
                                                matchedVal = option.value;
                                                break;
                                            }
                                        }
                                    }
                                    if (matchedVal !== null) {
                                        el.value = matchedVal;
                                    } else {
                                        el.value = value;
                                    }
                                } else {
                                    el.value = value;
                                }

                                el.dispatchEvent(new Event('input', { bubbles: true }));
                                el.dispatchEvent(new Event('change', { bubbles: true }));
                                
                                const originalBg = el.style.backgroundColor;
                                const originalTransition = el.style.transition;
                                el.style.backgroundColor = '#d1fae5';
                                el.style.transition = 'background-color 0.5s ease';
                                setTimeout(() => {
                                    el.style.backgroundColor = originalBg;
                                    setTimeout(() => el.style.transition = originalTransition, 500);
                                }, 800);
                                return true;
                            }
                        }
                        return false;
                    };

                    let successCount = 0;
                    if (fillField(['#patientName', '#name', 'input[name="patientName"]', 'input[name="name"]', 'input[placeholder*="Name" i]'], data.name)) successCount++;
                    if (fillField(['#dob', '#dateOfBirth', '#patientDob', 'input[name="dob"]', 'input[name="dateOfBirth"]', 'input[placeholder*="DOB" i]', 'input[placeholder*="Date" i]'], data.dob)) successCount++;
                    if (fillField(['#gender', '#sex', '#patientGender', 'select[name="gender"]', 'input[name="gender"]', 'input[placeholder*="Gender" i]'], data.gender)) successCount++;
                    if (fillField(['#aadhaar', '#aadhaarNumber', '#adhar', 'input[name="aadhaar"]', 'input[name="aadhaarNumber"]', 'input[placeholder*="Aadhaar" i]'], data.aadhaar)) successCount++;
                    if (fillField(['#address', '#patientAddress', 'textarea[name="address"]', 'input[name="address"]', 'textarea[placeholder*="Address" i]', 'input[placeholder*="Address" i]'], data.address)) successCount++;
                    
                    return successCount;
                },
                args: [extractedData]
            });

            if (injectionResults && injectionResults[0] && injectionResults[0].result > 0) {
                autoFillStatus.textContent = "Auto-fill successful! Registration form was successfully modified.";
                autoFillStatus.className = 'status-msg success';
            } else if (injectionResults && injectionResults[0] && injectionResults[0].result === 0) {
                autoFillStatus.textContent = "Data extracted, but no matching input fields were found on this specific page.";
                autoFillStatus.className = 'status-msg pending';
            }

        } catch (err) {
            console.error(err);
            loading.classList.add('hidden');
            if (err.message.includes('Cannot access contents of url "file:///')) {
                errorMsg.innerHTML = `⚠️ <b>Local File Access Denied:</b> Chrome strictly prevents extensions from modifying local files. <br><br> Go to <code>chrome://extensions</code>, find the "Aadhaar Auto-Fill" extension, click 'Details', and toggle <b>"Allow access to file URLs"</b>.`;
            } else {
                errorMsg.textContent = 'Connection Error: ' + err.message;
            }
            errorMsg.classList.remove('hidden');
        } finally {
            processBtn.disabled = false;
        }
    });
});
