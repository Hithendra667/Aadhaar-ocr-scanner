import React, { useState, useRef } from "react";
import ReactCrop from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';

function TextScanner() {
  const [imgSrc, setImgSrc] = useState('');
  const [crop, setCrop] = useState();
  const [completedCrop, setCompletedCrop] = useState(null);
  const [result, setResult] = useState(null);
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState("");

  const imgRef = useRef(null);

  const handleFileChange = async (e) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      setCrop(undefined); // reset crop
      setResult(null); // clear existing details
      setValidationError("");
      setImgSrc(""); // clear previous image in case it was loaded
      setIsValidating(true);

      const formData = new FormData();
      formData.append("file", file);

      try {
        const res = await fetch("http://127.0.0.1:8000/validate", {
          method: "POST",
          body: formData
        });

        setIsValidating(false);

        if (!res.ok) {
          throw new Error("Unable to connect to the Aadhaar validation service.");
        }

        const valResult = await res.json();
        console.log("Aadhaar Validation Result:", valResult);

        if (!valResult.is_valid) {
          setValidationError(`⚠️ Document validation failed. Score: ${valResult.score}/50. Reason: ${valResult.reason}`);
          return;
        }

        // Accepted! Load image into editor
        const reader = new FileReader();
        reader.addEventListener('load', () => setImgSrc(reader.result?.toString() || ''));
        reader.readAsDataURL(file);

      } catch (error) {
        console.error("Validation error:", error);
        setIsValidating(false);
        setValidationError("⚠️ Verification connection error: " + error.message);
      }
    }
  };

  const uploadImage = async (mode) => {
    if (!completedCrop || !completedCrop.width || !completedCrop.height || !imgRef.current) {
      alert("Please select an image and drag a box to crop the data area first!");
      return;
    }

    const image = imgRef.current;
    const canvas = document.createElement("canvas");

    // Scale pixel coords to match actual image dimensions
    const scaleX = image.naturalWidth / image.clientWidth;
    const scaleY = image.naturalHeight / image.clientHeight;

    canvas.width = completedCrop.width * scaleX;
    canvas.height = completedCrop.height * scaleY;
    const ctx = canvas.getContext("2d");

    ctx.drawImage(
      image,
      completedCrop.x * scaleX,
      completedCrop.y * scaleY,
      completedCrop.width * scaleX,
      completedCrop.height * scaleY,
      0,
      0,
      canvas.width,
      canvas.height
    );

    canvas.toBlob(async (blob) => {
      if (!blob) {
        console.error("Canvas is empty");
        return;
      }

      const formData = new FormData();
      formData.append("file", blob, "cropped.png");

      try {
        const res = await fetch("http://127.0.0.1:8000/ocr", {
          method: "POST",
          body: formData
        });

        if (!res.ok) {
          throw new Error("Server error");
        }

        const data = await res.json();
        console.log("OCR Result:", data);

        setResult(prev => {
          if (!prev) {
            return mode === 'front' ? data : { address: data.address };
          }
          if (mode === 'front') {
            return {
              ...prev,
              name: data.name || prev.name,
              dob: data.dob || prev.dob,
              gender: data.gender || prev.gender,
              aadhaar: data.aadhaar || prev.aadhaar,
            };
          } else {
            return {
              ...prev,
              address: data.address || prev.address
            };
          }
        });

      } catch (error) {
        console.error("Fetch error:", error);
        alert("Error connecting to backend");
      }
    }, "image/png");
  };

  return (
    <div style={{ textAlign: "center", padding: "20px", fontFamily: "sans-serif" }}>
      <h2>Aadhaar OCR - Select Boundary</h2>
      <p style={{ color: "#555" }}>Upload an image, then click & drag to draw a box around the text before extracting.</p>

      <input type="file" onChange={handleFileChange} style={{ fontSize: "16px" }} />
      
      {isValidating && (
        <div style={{ margin: "20px auto", color: "#007BFF", fontWeight: "bold" }}>
          ⏳ Verifying Aadhaar card authenticity... Please wait.
        </div>
      )}

      {validationError && (
        <div style={{ margin: "20px auto", padding: "12px", background: "#ffeef0", color: "#d9383a", border: "1px solid #f8c2c4", borderRadius: "5px", maxWidth: "600px", fontSize: "14px", fontWeight: "bold" }}>
          {validationError}
        </div>
      )}
      <br /><br />

      <div style={{ display: "flex", justifyContent: "center", alignItems: "flex-start", gap: "30px", marginTop: "20px", flexWrap: "wrap", width: "100%" }}>
        {/* Left Side: Image Crop and Button */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: "1", minWidth: "300px" }}>
          {imgSrc && (
            <div style={{ maxWidth: '800px', border: '2px dashed #ccc', padding: '10px', marginBottom: '20px' }}>
              <ReactCrop
                crop={crop}
                onChange={(c) => setCrop(c)}
                onComplete={(c) => setCompletedCrop(c)}
              >
                <img
                  ref={imgRef}
                  src={imgSrc}
                  style={{ maxHeight: '60vh', width: 'auto' }}
                  alt="Crop me"
                />
              </ReactCrop>
            </div>
          )}

          <div style={{ display: "flex", gap: "10px", marginTop: "10px" }}>
            <button
              onClick={() => uploadImage('front')}
              style={{ padding: "12px 20px", fontSize: "16px", cursor: "pointer", backgroundColor: "#007BFF", color: "white", border: "none", borderRadius: "5px", flex: 1 }}>
              Extract Front Details
            </button>
            <button
              onClick={() => uploadImage('address')}
              style={{ padding: "12px 20px", fontSize: "16px", cursor: "pointer", backgroundColor: "#28a745", color: "white", border: "none", borderRadius: "5px", flex: 1 }}>
              Extract Address
            </button>
          </div>
        </div>

        {/* Right Side: Result */}
        {result && (
          <div style={{ textAlign: "left", background: "#f4f4f4", padding: "20px", borderRadius: "8px", minWidth: "300px", boxShadow: "0 4px 8px rgba(0,0,0,0.1)", flex: "0 0 350px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ marginTop: 0 }}>Extracted Details</h3>
              <button onClick={() => setResult(null)} style={{ padding: "5px 10px", background: "#ff4d4f", color: "white", border: "none", borderRadius: "4px", cursor: "pointer" }}>Clear</button>
            </div>

            <p><strong>Name:</strong> {result.name || <span style={{ color: "gray" }}>Not Found</span>}</p>
            <p><strong>DOB:</strong> {result.dob || <span style={{ color: "gray" }}>Not Found</span>}</p>
            <p><strong>Gender:</strong> {result.gender || <span style={{ color: "gray" }}>Not Found</span>}</p>
            <p><strong>Aadhaar:</strong> {result.aadhaar || <span style={{ color: "gray" }}>Not Found</span>}</p>
            {result.address && (
              <div style={{ marginTop: "10px" }}>
                <strong>Address:</strong>
                <p style={{ whiteSpace: "pre-wrap", background: "#fff", padding: "10px", borderRadius: "4px", border: "1px solid #ddd", margin: "5px 0 0 0" }}>
                  {result.address}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default TextScanner;