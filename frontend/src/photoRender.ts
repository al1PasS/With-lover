export const MAX_PIXELS = 50_000_000;
export const MAX_COMPRESSED_BYTES = 1_500_000;

function canvasBlob(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  type: string,
  quality: number,
) {
  if ("convertToBlob" in canvas)
    return canvas.convertToBlob({ type, quality: quality / 100 });
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("无法压缩这张照片"));
      },
      type,
      quality / 100,
    );
  });
}

async function encodePhoto(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  quality: number,
  preserveTransparency: boolean,
) {
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  if (preserveTransparency) {
    for (let i = 3; i < pixels.data.length; i += 4) {
      // Browsers without WebP encoding return PNG, which also preserves alpha.
      if (pixels.data[i] < 255)
        return canvasBlob(canvas, "image/webp", quality);
    }
  }
  try {
    const { default: encode } = await import("@jsquash/jpeg/encode.js");
    return new Blob([await encode(pixels, { quality })], {
      type: "image/jpeg",
    });
  } catch {
    return canvasBlob(canvas, "image/jpeg", quality);
  }
}

export type PhotoOptions = {
  maxSide?: number;
  quality?: number;
  panorama?: boolean;
  preserveTransparency?: boolean;
};

export function photoDimensions(
  source: ImageBitmap | HTMLImageElement,
  panorama = false,
) {
  const width = "naturalWidth" in source ? source.naturalWidth : source.width;
  const height =
    "naturalHeight" in source ? source.naturalHeight : source.height;
  if (!width || !height || width * height > MAX_PIXELS)
    throw new Error("照片分辨率过大，请缩小后再试");
  const ratio = width / height;
  if (panorama && (ratio < 6 || ratio > 8))
    throw new Error("长卷比例需要在 6:1 至 8:1 之间，推荐使用 7:1");
  return { width, height };
}

export async function renderPhoto(
  source: ImageBitmap | HTMLImageElement,
  {
    maxSide = 1800,
    quality = 86,
    panorama = false,
    preserveTransparency = false,
  }: PhotoOptions,
): Promise<Blob> {
  const canvas =
    typeof document === "undefined"
      ? new OffscreenCanvas(1, 1)
      : document.createElement("canvas");
  try {
    const { width, height } = photoDimensions(source, panorama);
    const context = canvas.getContext("2d", { alpha: preserveTransparency });
    if (!context || !("drawImage" in context)) throw new Error("无法准备照片");
    let scale = Math.min(1, maxSide / Math.max(width, height));
    for (let attempt = 0; attempt < 5; attempt++) {
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      if (panorama)
        canvas.height = Math.min(
          Math.floor(canvas.width / 6),
          Math.max(Math.ceil(canvas.width / 8), canvas.height),
        );
      context.imageSmoothingQuality = "high";
      if (!preserveTransparency) {
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.drawImage(source, 0, 0, canvas.width, canvas.height);
      const blob = await encodePhoto(
        canvas,
        context,
        quality,
        preserveTransparency,
      );
      if (blob.size > 0 && blob.size <= MAX_COMPRESSED_BYTES) return blob;
      scale *= 0.75;
    }
    throw new Error("无法将照片压缩到上传大小，请换一张再试");
  } finally {
    if ("close" in source) source.close();
    canvas.width = canvas.height = 1;
  }
}
