from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import pytesseract
import cv2
import numpy as np
import re

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def clean_name(raw):
    """Keep only English letters, spaces, and dots. Strips Kannada/Unicode chars and symbols."""
    cleaned = re.sub(r"[^A-Za-z\s\.]", "", raw)
    return " ".join(cleaned.split()).strip()

def extract_data(text):

    aadhaar = re.search(r"\d{4}\s\d{4}\s\d{4}", text)
    dob = re.search(r"\d{2}/\d{2}/\d{4}", text)
    # Case-insensitive: matches Male, MALE, Female, FEMALE
    gender = re.search(r"\bMale\b|\bFemale\b", text, re.IGNORECASE)

    name = ""

    lines = [l for l in text.split("\n") if l.strip()]

    for i, line in enumerate(lines):
        if "DOB" in line or "Date of Birth" in line:
            if i > 0:
                name = clean_name(lines[i - 1])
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
        "dob": dob.group() if dob else "",
        "gender": gender.group().capitalize() if gender else "",
        "aadhaar": aadhaar.group() if aadhaar else "",
        "address": address
    }

@app.post("/ocr")
async def ocr(file: UploadFile = File(...)):

    contents = await file.read()

    nparr = np.frombuffer(contents, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)

    thresh = cv2.threshold(gray, 0, 255,
                           cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]

    text = pytesseract.image_to_string(thresh)

    data = extract_data(text)

    return data