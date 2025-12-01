
export interface ProcessImageOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  watermarkLines?: string[];
  maxSizeKB?: number;
}

/**
 * Resizes, compresses, and optionally watermarks an image file.
 * Optimized to hit target size (default 50KB) efficiently without heavy iteration.
 */
export const processImage = (file: File, options: ProcessImageOptions): Promise<string> => {
  const {
      maxWidth = 1024,
      maxHeight = 1024,
      quality = 0.7,
      watermarkLines = [],
      maxSizeKB = 50
  } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        // Heuristic: For 50KB, roughly 600x600 to 800x800 pixels is safe at 0.7 quality for JPEGs.
        // If user requested 50KB, we override potentially large maxWidth/maxHeight to avoid waste.
        let effectiveMaxWidth = maxWidth;
        let effectiveMaxHeight = maxHeight;
        let effectiveQuality = quality;

        // Smart optimization: If target is strict (<= 50KB), cap dimensions and quality
        // proactively to avoid the expensive second-pass loop.
        if (maxSizeKB <= 50) {
            effectiveMaxWidth = Math.min(maxWidth, 600);
            effectiveMaxHeight = Math.min(maxHeight, 600);
            effectiveQuality = Math.min(quality, 0.6);
        } else if (maxSizeKB <= 100) {
            effectiveMaxWidth = Math.min(maxWidth, 800);
            effectiveMaxHeight = Math.min(maxHeight, 800);
        }

        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > effectiveMaxWidth) {
            height *= effectiveMaxWidth / width;
            width = effectiveMaxWidth;
          }
        } else {
          if (height > effectiveMaxHeight) {
            width *= effectiveMaxHeight / height;
            height = effectiveMaxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(width);
        canvas.height = Math.floor(height);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            reject(new Error('Could not get canvas context'));
            return;
        }

        // Draw base image
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // Draw Watermark
        if (watermarkLines.length > 0) {
            const fontSize = Math.max(10, Math.min(canvas.width, canvas.height) / 25);
            ctx.font = `bold ${fontSize}px Arial`;
            const padding = fontSize * 0.5;
            const textHeight = watermarkLines.length * (fontSize + padding) + padding;

            // Semi-transparent background for readability
            ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
            ctx.fillRect(0, canvas.height - textHeight, canvas.width, textHeight);

            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            watermarkLines.forEach((line, index) => {
                const y = canvas.height - textHeight + (fontSize + padding) * (index + 1) - 4;
                ctx.fillText(line, padding, y);
            });
        }

        // First pass: Try calculated quality
        let dataUrl = canvas.toDataURL('image/jpeg', effectiveQuality);

        // Check size
        let base64Content = dataUrl.split(',')[1];
        let sizeInBytes = Math.ceil(base64Content.length * 0.75);
        const maxBytes = maxSizeKB * 1024;

        // If still too big, do one aggressive pass reducing dimensions and quality
        if (sizeInBytes > maxBytes) {
            const scale = 0.7; // Reduce dimensions by 30%
            const smallCanvas = document.createElement('canvas');
            smallCanvas.width = canvas.width * scale;
            smallCanvas.height = canvas.height * scale;
            const smallCtx = smallCanvas.getContext('2d');
            if (smallCtx) {
                smallCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
                // Lower quality significantly to ensure we hit the target
                dataUrl = smallCanvas.toDataURL('image/jpeg', 0.5);
                base64Content = dataUrl.split(',')[1];
            }
        }

        resolve(base64Content);
      };
      img.onerror = (error) => reject(error);
    };
    reader.onerror = (error) => reject(error);
  });
};

/**
 * Triggers a browser download for a given data URL.
 */
export const triggerDownload = (dataUrl: string, filename: string) => {
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
};
