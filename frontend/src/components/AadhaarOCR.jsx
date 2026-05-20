import React, { useState } from "react";

function AadhaarOCR() {

  const [imageFile, setImageFile] = useState(null);
  const [result, setResult] = useState(null);

  const handleFileChange = (e) => {
    setImageFile(e.target.files[0]);
  };

  const uploadImage = async () => {
    if (!imageFile) {
      alert("Please select an image file first!");
      return;
    }

    const formData = new FormData();
    formData.append("file", imageFile);

    try {
      const res = await fetch("http://127.0.0.1:8000/ocr",{
        method:"POST",
        body: formData
      });

      if (!res.ok) {
        throw new Error("Server returned an error");
      }

      const data = await res.json();
      setResult(data);
    } catch (error) {
      console.error("Upload error:", error);
      alert("Failed to connect to the OCR backend or process the image.");
    }
  };

  return (
    <div>

      <h2>Aadhaar OCR Scanner</h2>

      <input type="file" onChange={handleFileChange} />

      <button onClick={uploadImage}>
        Extract Data
      </button>

      {result && (
        <div>
          <p>Name: {result.name}</p>
          <p>DOB: {result.dob}</p>
          <p>Gender: {result.gender}</p>
          <p>Aadhaar: {result.aadhaar}</p>
        </div>
      )}

    </div>
  );
}

export default AadhaarOCR;