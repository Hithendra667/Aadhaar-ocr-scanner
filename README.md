# Aadhaar OCR Scanner & Auto-Fill Extension

A modern, high-accuracy Aadhaar card OCR reader and automated web form auto-filler built using FastAPI, React, OpenCV, Tesseract OCR, and a Manifest V3 Chrome Extension.

This project is designed to easily scan scanned images or photographs of Aadhaar cards (both front and back/address sides), perform intelligent OCR, and automatically populate target hospital registration/web forms, complete with visual feedback.

---

## 🚀 Features

*   **Intelligent Image Preprocessing (OpenCV):**
    *   **Deskewing:** Dominant text angle detection and automatic straightening.
    *   **Laminate/Glare Reduction:** Multi-stage fast non-local means denoising and adaptive contrast enhancement (CLAHE).
    *   **Adaptive Binarization:** Auto-thresholding to extract clean text from unevenly lit camera photos.
*   **Mathematical Document Validation:**
    *   Integrates the mathematical **Verhoeff algorithm** (a base-10 dihedral group D5 checksum) to mathematically validate 12-digit Aadhaar card numbers, minimizing OCR misreads.
*   **Google Chrome Extension (Manifest V3):**
    *   Modern extension popup window UI with clean CSS animations and custom loaders.
    *   Automatic form field auto-filling via DOM injection (`content.js`), highlighting auto-filled inputs green.
*   **React Frontend Dashboard:**
    *   Responsive React dashboard with active crop capability using `react-image-crop`, allowing manual bounding-box cropping of targeted sections (e.g. only crop name, only crop address) before querying OCR.

---

## 📁 Repository Structure

```text
├── backend/
│   ├── aadhaar_validator.py   # Verhoeff mathematical algorithm & card validation logic
│   ├── main.py                # Version 1 Backend: Pure OCR API
│   ├── main_v2.py             # Version 2 Backend: OCR + Document Validation + Multi-stage Preprocessing
│   └── venv/                  # Python Virtual Environment
├── extension/
│   ├── manifest.json          # Chrome Extension configuration (V3)
│   ├── popup.html             # Premium popup interface
│   ├── popup.css              # Custom styled animations and CSS components
│   ├── popup.js               # Extension handler (API calling + file uploading)
│   ├── content.js             # Dom injection script for auto-filling inputs
│   └── mock_manorama.html     # Mock hospital system for local extension testing
├── frontend/
│   ├── src/
│   │   ├── App.js             # React entry point
│   │   ├── TextScanner.jsx    # Version 2 UI: Active Cropping & Bounding Boxes
│   │   └── components/
│   │       └── AadhaarOCR.jsx # Version 1 UI: Simple file picker and extract button
│   └── package.json           # React dependencies and scripts
└── README.md                  # Project documentation (this file)
```

---

## 🛠️ Installation & Setup

### Prerequisites
*   **Python 3.8+**
*   **Node.js & npm**
*   **Tesseract OCR engine** (Install on your machine):
    *   *Ubuntu/Linux:* `sudo apt install tesseract-ocr`
    *   *macOS:* `brew install tesseract`
    *   *Windows:* Download installer and add to System PATH.

---

## 🏁 Running the Application

This project supports two architectures: **Version 1 (Simple OCR)** and **Version 2 (Advanced Bounding-Box Crops & Validation)**.

### 1. Version 1 (Simple OCR Interface)
Run the simple extraction form without target cropping.

#### Start the Backend:
```bash
cd backend
./venv/bin/uvicorn main:app --host 127.0.0.1 --port 8000 --reload
```
#### Configure & Start Frontend:
1. Ensure [App.js](frontend/src/App.js) imports and renders `<AadhaarOCR />`.
2. Start the React server:
   ```bash
   cd frontend
   npm start
   ```
3. Open [http://localhost:3000](http://localhost:3000) to select an Aadhaar card image and extract details directly.

---

### 2. Version 2 (Advanced Bounding-Box Bounding & Validation)
Provides structured cropping and automatic document validation.

#### Start the Backend:
```bash
cd backend
./venv/bin/uvicorn main_v2:app --host 127.0.0.1 --port 8000 --reload
```
#### Configure & Start Frontend:
1. Ensure [App.js](frontend/src/App.js) imports and renders `<TextScanner />`.
2. Start the React server:
   ```bash
   cd frontend
   npm start
   ```
3. Open [http://localhost:3000](http://localhost:3000). Crop your selected region and click **Extract Front Details** or **Extract Address** to targetedly read specific parts of the card.

---

## 🔌 Running the Google Chrome Extension

The extension works on top of the running Python FastAPI backend server.

1. **Start the backend** (either `main.py` or `main_v2.py` on port `8000`).
2. Open Google Chrome and go to `chrome://extensions`.
3. In the top-right corner, toggle **Developer mode** to ON.
4. Click **Load unpacked** in the top-left.
5. Select the `extension/` directory from this repository.
6. Open `extension/mock_manorama.html` directly in your Chrome browser to test the auto-fill feature.
7. Click the Extension icon in your toolbar, select an Aadhaar card, click **Scan Details**, and then click **Auto-Fill Form**!

---

## 🔒 Security Note
*   All images processed by the local FastAPI server remain stored and executed locally. No data is transmitted to external cloud systems, maintaining 100% data security for highly sensitive Aadhaar documents.
