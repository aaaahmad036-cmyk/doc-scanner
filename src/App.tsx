import React, { useState, useRef, useCallback, useEffect } from 'react';
import Webcam from 'react-webcam';
import jsPDF from 'jspdf';
import './App.css';

function App() {
  const webcamRef = useRef<Webcam>(null);
  const [imgSrc, setImgSrc] = useState<string | null>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [filter, setFilter] = useState<string>('none');
  const [previewSrc, setPreviewSrc] = useState<string | null>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // AI Image Processing (Auto-Crop)
  const processImageWithAI = (imageSrc: string) => {
    setIsProcessing(true);
    const img = new Image();
    img.src = imageSrc;
    
    const timeout = setTimeout(() => {
      setPreviewSrc(imageSrc);
      setIsProcessing(false);
    }, 4000); 

    img.onload = () => {
      try {
        const jscanifyLib = (window as any).jscanify;
        if ((window as any).cv && jscanifyLib) {
          const scanner = new jscanifyLib();
          const extractedCanvas = scanner.extractPaper(img, img.width, img.height);
          clearTimeout(timeout);
          if (extractedCanvas) {
            setPreviewSrc(extractedCanvas.toDataURL('image/jpeg'));
          } else {
            setPreviewSrc(imageSrc); 
          }
        } else {
          clearTimeout(timeout);
          setPreviewSrc(imageSrc);
        }
      } catch (error) {
        clearTimeout(timeout);
        setPreviewSrc(imageSrc);
      }
      setIsProcessing(false);
    };
  };

  // Capture Function
  const capture = useCallback(() => {
    const imageSrc = webcamRef.current?.getScreenshot();
    if (imageSrc) {
      setImgSrc(imageSrc);
      setIsCameraOpen(false);
      processImageWithAI(imageSrc);
    }
  }, [webcamRef]);

  // AUTO-CAPTURE TIMER (4 SECONDS) - FIXED TS ERROR HERE
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (isCameraOpen) {
      timer = setTimeout(() => {
        capture(); 
      }, 4000); 
    }
    return () => clearTimeout(timer); 
  }, [isCameraOpen, capture]);

  // Upload Handler - FIXED USAGE
  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64String = reader.result as string;
        setImgSrc(base64String);
        processImageWithAI(base64String);
      };
      reader.readAsDataURL(file);
    }
  };

  // Filters Logic
  const applyFilterToImage = (src: string, filterType: string): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.src = src;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(src);
        ctx.drawImage(img, 0, 0);
        
        if (filterType !== 'none') {
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const data = imageData.data;
          for (let i = 0; i < data.length; i += 4) {
            let r = data[i]; let g = data[i + 1]; let b = data[i + 2];
            let gray = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            if (filterType === 'grayscale') {
              data[i] = gray; data[i + 1] = gray; data[i + 2] = gray;
            } else if (filterType === 'bw') {
              const val = gray > 135 ? 255 : 0;
              data[i] = val; data[i + 1] = val; data[i + 2] = val;
            } else if (filterType === 'light') {
              data[i] = Math.min(255, r * 1.2 + 20);
              data[i + 1] = Math.min(255, g * 1.2 + 20);
              data[i + 2] = Math.min(255, b * 1.2 + 20);
            } else if (filterType === 'color') {
              const factor = 1.3; 
              data[i] = Math.min(255, Math.max(0, factor * (r - 128) + 128));
              data[i + 1] = Math.min(255, Math.max(0, factor * (g - 128) + 128));
              data[i + 2] = Math.min(255, Math.max(0, factor * (b - 128) + 128));
            }
          }
          ctx.putImageData(imageData, 0, 0);
        }
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      };
    });
  };

  const handleFilterChange = async (newFilter: string) => {
    setFilter(newFilter);
    if (imgSrc) {
      const filtered = await applyFilterToImage(imgSrc, newFilter);
      setPreviewSrc(filtered);
    }
  };

  const downloadPDF = async () => {
    if (!previewSrc) return;
    const img = new Image();
    img.src = previewSrc;
    img.onload = () => {
      const pdf = new jsPDF(img.width > img.height ? 'l' : 'p');
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      const imgRatio = img.width / img.height;
      const pdfRatio = pdfWidth / pdfHeight;
      let finalWidth = pdfWidth; let finalHeight = pdfHeight;
      if (imgRatio > pdfRatio) { finalHeight = pdfWidth / imgRatio; } 
      else { finalWidth = pdfHeight * imgRatio; }
      pdf.addImage(previewSrc, 'JPEG', (pdfWidth - finalWidth)/2, (pdfHeight - finalHeight)/2, finalWidth, finalHeight);
      pdf.save('Scanned_Document.pdf');
    };
  };

  const resetScanner = () => {
    setImgSrc(null); setPreviewSrc(null); setIsCameraOpen(false); setFilter('none');
  };

  const filters = [
    { id: 'none', name: 'Original' },
    { id: 'color', name: 'Auto-Color' },
    { id: 'light', name: 'Light Text' },
    { id: 'grayscale', name: 'Grayscale' },
    { id: 'bw', name: 'B&W (Magic)' }
  ];

  return (
    <div className="app-container">
      <header className="navbar">
        <h1>📄 Doc Scanner</h1>
      </header>
      
      <main className="main-content">
        {!isCameraOpen && !imgSrc && !isProcessing && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <h2>Apna Document Scan Karein</h2>
            <p>Auto-Capture aur Filters ke saath.</p>
            
            <button className="scan-btn" onClick={() => setIsCameraOpen(true)}>
              Start Camera
            </button>
            
            {/* Upload Image Button - ADDED BACK */}
            <button 
              className="scan-btn" 
              style={{ backgroundColor: '#6c757d', marginTop: '10px' }} 
              onClick={() => fileInputRef.current?.click()}
            >
              📁 Upload Image (Test)
            </button>
            <input type="file" accept="image/*" ref={fileInputRef} onChange={handleImageUpload} style={{ display: 'none' }} />
          </div>
        )}

        {/* CAMERA SCREEN */}
        {isCameraOpen && (
          <div className="camera-container">
            <div className="camera-overlay">
              <div className="corner top-left"></div>
              <div className="corner top-right"></div>
              <div className="corner bottom-left"></div>
              <div className="corner bottom-right"></div>
            </div>
            
            <Webcam
              audio={false}
              ref={webcamRef}
              screenshotFormat="image/jpeg"
              videoConstraints={{ facingMode: "environment" }}
              className="webcam-view"
            />
            <p style={{ marginTop: '10px', color: '#e63946', fontWeight: 'bold' }}>
              Document rakhein... (4 sec me auto click hoga)
            </p>
            <button className="scan-btn" onClick={capture} style={{ marginTop: '15px' }}>
              📸 Capture Now
            </button>
            <button className="scan-btn cancel-btn" onClick={() => setIsCameraOpen(false)}>
              Close Camera
            </button>
          </div>
        )}

        {isProcessing && (
          <div className="camera-container">
            <h3>🤖 AI Document Detect kar rahi hai...</h3>
            <div className="loader"></div>
          </div>
        )}

        {previewSrc && !isProcessing && (
          <div className="camera-container">
            <h3>Scan Preview</h3>
            
            <div className="filter-buttons">
              {filters.map((f) => (
                <button 
                  key={f.id}
                  className={`filter-btn ${filter === f.id ? 'active' : ''}`} 
                  onClick={() => handleFilterChange(f.id)}
                > 
                  {f.name} 
                </button>
              ))}
            </div>

            <img src={previewSrc} alt="Scanned Document" className="webcam-view" />
            
            <div className="action-buttons">
              <button className="scan-btn" onClick={downloadPDF}>
                ⬇️ Download PDF
              </button>
              <button className="scan-btn cancel-btn" onClick={resetScanner}>
                🔄 Retake
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;