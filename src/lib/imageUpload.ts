const MAX_DATA_URL_LENGTH = 95000;

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a supported image.'));
      img.onload = () => resolve(img);
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function optimizeGalleryImage(file: File): Promise<{
  dataUrl: string;
  approxKb: number;
}> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (JPG, PNG, or WebP).');
  }

  const img = await loadImageElement(file);
  const attempts = [
    { maxDim: 760, quality: 0.84 },
    { maxDim: 640, quality: 0.74 },
    { maxDim: 520, quality: 0.64 },
    { maxDim: 440, quality: 0.56 },
  ];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processing is unavailable in this browser.');
  }

  for (const { maxDim, quality } of attempts) {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));

    canvas.width = width;
    canvas.height = height;
    ctx.fillStyle = '#FAF9F7';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    if (dataUrl.length <= MAX_DATA_URL_LENGTH) {
      return {
        dataUrl,
        approxKb: Math.max(1, Math.round((dataUrl.length * 0.75) / 1024)),
      };
    }
  }

  throw new Error('Image is too large even after compression. Please choose a smaller photo.');
}
