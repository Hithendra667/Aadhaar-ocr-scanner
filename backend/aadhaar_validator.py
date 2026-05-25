import re

# ---------- Verhoeff Checksum Tables ----------
# UIDAI Aadhaar cards use the Verhoeff algorithm to mathematically eliminate false 12-digit numbers.
VERHOEFF_MULTIPLIER = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
    [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
    [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
    [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
    [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
    [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]
]

VERHOEFF_PERMUTATION = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
    [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
    [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
    [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
    [7, 0, 4, 6, 9, 1, 3, 5, 8, 2]
]

def validate_verhoeff(number_str: str) -> bool:
    """
    Validates a 12-digit number using the mathematical Verhoeff checksum algorithm.
    Used for verifying genuine Aadhaar numbers.
    """
    digits = [int(char) for char in re.sub(r"[^\d]", "", number_str)]
    if len(digits) != 12:
        return False
    
    checksum = 0
    # Process digits in reverse order
    for i, digit in enumerate(reversed(digits)):
        checksum = VERHOEFF_MULTIPLIER[checksum][VERHOEFF_PERMUTATION[i % 8][digit]]
    return checksum == 0


def validate_aadhaar(text: str) -> dict:
    """
    Validates OCR-extracted text to check if the uploaded document is an Aadhaar card.
    
    Returns a detailed dictionary with the following attributes:
      - is_valid (bool): True if score >= 50, otherwise False.
      - score (int): Total computed validation score.
      - matched_keywords (list): Keywords found in OCR text.
      - has_aadhaar_number (bool): Whether 12-digit pattern is present.
      - verhoeff_valid (bool): Whether Aadhaar number is mathematically valid.
      - reason (str): Descriptive validation result statement.
    """
    keywords = [
        "government of india",
        "unique identification authority",
        "aadhaar",
        "dob",
        "male",
        "female"
    ]

    score = 0
    text_lower = text.lower()
    matched_keywords = []

    # 1. Detect Aadhaar Keywords (+20 points per keyword)
    for keyword in keywords:
        if keyword in text_lower:
            score += 20
            matched_keywords.append(keyword)

    # 2. Detect Aadhaar Number Regex (+40 points if present)
    aadhaar_pattern = r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b"
    aadhaar_match = re.search(aadhaar_pattern, text)
    
    has_aadhaar_number = False
    verhoeff_valid = False
    matched_number = ""

    if aadhaar_match:
        has_aadhaar_number = True
        matched_number = aadhaar_match.group()
        score += 40
        
        # Secondary Verification: Run mathematical check on Aadhaar number
        raw_num = re.sub(r"[^\d]", "", matched_number)
        verhoeff_valid = validate_verhoeff(raw_num)

    # Classification Threshold: Card is accepted if total score is at least 50 points
    is_valid = score >= 50

    # Human-readable status details
    if is_valid:
        reason = "Aadhaar document accepted."
        if has_aadhaar_number and not verhoeff_valid:
            reason += " Warning: Matched number pattern but failed UIDAI Verhoeff checksum check."
    else:
        reason = f"Document rejected. Score is {score}/50 (insufficient Aadhaar keywords or pattern match)."

    return {
        "is_valid": is_valid,
        "score": score,
        "matched_keywords": matched_keywords,
        "has_aadhaar_number": has_aadhaar_number,
        "verhoeff_valid": verhoeff_valid,
        "matched_number": matched_number,
        "reason": reason
    }
