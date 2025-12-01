
// OCR Service Stub
// Tesseract.js has been removed from the project in favor of Serverless Gemini AI.
// This file is kept as a placeholder to prevent import errors in legacy components.

export const initOcr = async () => {
    console.warn("Local OCR is disabled. Please use Gemini Service.");
    return null;
};

export const detectWeightLocal = async (base64Image: string): Promise<number | null> => {
    console.warn("detectWeightLocal called but Local OCR is disabled. Returning null.");
    return null;
};
