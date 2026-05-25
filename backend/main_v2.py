from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import pytesseract
import cv2
import numpy as np
import re
from aadhaar_validator import validate_aadhaar

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Relaxed for Chrome Extension integration
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------- Helpers ----------

def clean_name(raw):
    """Keep only English letters, spaces, and dots. Strips Kannada/Unicode chars and symbols."""
    cleaned = re.sub(r"[^A-Za-z\s\.]", "", raw)
    cleaned = " ".join(cleaned.split()).strip()
    
    # Skip common header and metadata words to avoid false positive name matches
    skip_keywords = ["government", "india", "unique", "identification", "authority", "enrollment", "help", "download", "male", "female", "phone"]
    cleaned_lower = cleaned.lower()
    if any(kw in cleaned_lower for kw in skip_keywords):
        return ""
        
    # Name should ideally be reasonably short but not empty, and contain at least 2 characters
    if len(cleaned) < 2:
        return ""
        
    return cleaned


def deskew(image):
    """Detect dominant text angle and rotate the image to straighten it."""
    coords = np.column_stack(np.where(image > 0))
    if coords.shape[0] == 0:
        return image
    angle = cv2.minAreaRect(coords)[-1]
    if angle < -45:
        angle = -(90 + angle)
    else:
        angle = -angle
    # Only correct if skew is meaningful (> 0.5 degrees)
    if abs(angle) < 0.5:
        return image
    (h, w) = image.shape[:2]
    center = (w // 2, h // 2)
    M = cv2.getRotationMatrix2D(center, angle, 1.0)
    rotated = cv2.warpAffine(image, M, (w, h), flags=cv2.INTER_CUBIC,
                              borderMode=cv2.BORDER_REPLICATE)
    return rotated


def preprocess(image):
    """
    Multi-stage preprocessing designed to handle:
      - Laminated / plastic-sleeved cards (glare, background bleed-through)
      - Photographed cards (varying lighting, slight rotation)
      - Clean flat scans (no degradation)
    """
    # Resize to standard width (about 1000px) to normalize text thickness
    # This prevents adaptiveThreshold from washing out thick text on close-up photos
    h, w = image.shape[:2]
    new_w = 1000
    new_h = int(h * (new_w / w))
    image = cv2.resize(image, (new_w, new_h), interpolation=cv2.INTER_AREA)

    # 1. Convert to grayscale
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    # 2. Denoise — removes laminate grain, plastic texture noise
    denoised = cv2.fastNlMeansDenoising(gray, h=15, templateWindowSize=7, searchWindowSize=21)

    # 3. CLAHE — adaptive contrast enhancement, handles uneven glare region by region
    clahe = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(denoised)

    # 4. Adaptive thresholding — large blocksize handles varying brightness without destroying thick text
    thresh = cv2.adaptiveThreshold(
        enhanced, 255,
        cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv2.THRESH_BINARY,
        blockSize=51,
        C=9
    )

    # 5. Morphological opening — removes small noise dots from laminate/background
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (1, 1))
    cleaned = cv2.morphologyEx(thresh, cv2.MORPH_OPEN, kernel)

    # 6. Deskew — corrects slight rotation from photographed/laminated cards
    deskewed = deskew(cleaned)

    return deskewed


def extract_data(text):
    # Matches space-separated, hyphen-separated, or contiguous 12-digit Aadhaar formats
    aadhaar_match = re.search(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b", text)
    aadhaar = ""
    if aadhaar_match:
        raw_num = re.sub(r"[^\d]", "", aadhaar_match.group())
        aadhaar = f"{raw_num[:4]} {raw_num[4:8]} {raw_num[8:]}"

    # Matches DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
    dob_match = re.search(r"\b\d{2}[/\.-]\d{2}[/\.-]\d{4}\b", text)
    dob = ""
    if dob_match:
        dob = dob_match.group().replace("-", "/").replace(".", "/")

    gender = re.search(r"\bMale\b|\bFemale\b", text, re.IGNORECASE)

    name = ""
    lines = [l for l in text.split("\n") if l.strip()]

    for i, line in enumerate(lines):
        line_lower = line.lower()
        if "dob" in line_lower or "birth" in line_lower or "yob" in line_lower:
            # Scan backwards from DOB line — skip lines that are purely
            # Kannada/regional script or match headers
            for j in range(i - 1, -1, -1):
                candidate = clean_name(lines[j])
                if candidate:  # first non-empty valid English line above DOB
                    name = candidate
                    break
            break

    address_match = re.search(r"(?i)address\s*[:\-]*\s*(.*)", text, re.DOTALL)
    if address_match:
        address = address_match.group(1).strip()
    else:
        # If no explicit address keyword, but we also didn't find Aadhaar or DOB, 
        # it's likely a targeted crop of the address field itself.
        if not aadhaar and not dob and text.strip():
            address = text.strip()
        else:
            address = ""

    return {
        "name": name,
        "dob": dob,
        "gender": gender.group().capitalize() if gender else "",
        "aadhaar": aadhaar,
        "address": address
    }


# ---------- Endpoints ----------

@app.post("/validate")
async def validate(file: UploadFile = File(...)):
    contents = await file.read()
    
    nparr = np.frombuffer(contents, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    
    # Preprocess the entire image for OCR verification
    processed = preprocess(image)
    
    # Use standard OCR configuration for full-document layout validation
    custom_config = r"--oem 3 --psm 3"
    text = pytesseract.image_to_string(processed, config=custom_config)
    
    validation = validate_aadhaar(text)
    print(f"FULL IMAGE VALIDATION RESULT FOR {file.filename}: {validation}")
    
    return validation


@app.post("/ocr")
async def ocr(file: UploadFile = File(...)):
    contents = await file.read()

    # Save incoming image for debugging
    import os
    os.makedirs("/tmp/ocr_debug", exist_ok=True)
    with open(f"/tmp/ocr_debug/{file.filename}", "wb") as f:
        f.write(contents)

    nparr = np.frombuffer(contents, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

    processed = preprocess(image)
    cv2.imwrite(f"/tmp/ocr_debug/processed_{file.filename}", processed)

    # Tesseract config: PSM 6 = assume a single uniform block of text
    custom_config = r"--oem 3 --psm 6"
    text = pytesseract.image_to_string(processed, config=custom_config)

    print(f"\n--- OCR TEXT FOR {file.filename} ---\n{text}\n-------------------")

    data = extract_data(text)
    print(f"EXTRACTED DATA: {data}")

    return data