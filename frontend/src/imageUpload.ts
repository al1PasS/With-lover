import {
  MAX_PIXELS,
  MAX_COMPRESSED_BYTES,
  photoDimensions,
  renderPhoto,
  type PhotoOptions,
} from "./photoRender";
import type { PhotoInput, PhotoResult } from "./memoryPhoto.worker";

export const MAX_IMAGE_MB = 50;
export const MAX_IMAGE_BYTES = MAX_IMAGE_MB * 1024 * 1024;
export const PHOTO_ACCEPT = "image/*,.heic,.heif";
export const PHOTO_SIZE_ERROR = `单张照片不能超过 ${MAX_IMAGE_MB} MB`;

const HEIF_BRANDS = /^(mif1|msf1|hei[cxms]|hev[cxms])$/;

export class ImageReadError extends Error {}

function loadImage(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  const image = new Image();
  return new Promise<HTMLImageElement>((resolve, reject) => {
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = url;
  }).finally(() => URL.revokeObjectURL(url));
}

async function decodePhoto(file: File, useBitmap = true) {
  if (useBitmap && typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // Fall through to the browser's image element decoder.
    }
  }
  try {
    return await loadImage(file);
  } catch {
    try {
      const header = await file.slice(0, 12).text();
      if (
        /\.hei[cf]$/i.test(file.name) ||
        /^image\/hei[cf](?:-sequence)?$/i.test(file.type) ||
        (header.slice(4, 8) === "ftyp" && HEIF_BRANDS.test(header.slice(8)))
      ) {
        const { heicTo } = await import("heic-to/csp");
        if (useBitmap && typeof createImageBitmap === "function")
          return await heicTo({ blob: file, type: "bitmap" });
        return await loadImage(await heicTo({ blob: file, type: "image/png" }));
      }
    } catch {
      // Use the same actionable error for malformed and unsupported images.
    }
    throw new ImageReadError("无法读取这张照片，请换一张再试");
  }
}

// Check the encoded image, not its dimensions or file size. Even a single
// non-transparent pixel is valid. Only read same-origin or local image data.
export function isTransparentPhoto(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  try {
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new ImageReadError("无法检查照片，请重新选择");
    // An opaque sample proves the image is visible. A transparent sample
    // proves nothing: check every pixel before flagging sparse images.
    const { naturalWidth: width, naturalHeight: height } = image;
    context.drawImage(
      image,
      Math.floor(width / 2),
      Math.floor(height / 2),
      1,
      1,
      0,
      0,
      1,
      1,
    );
    if (context.getImageData(0, 0, 1, 1).data[3]) return false;
    canvas.width = width;
    canvas.height = height;
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) return false;
    // Do not label an existing photo as empty on a device that cannot
    // even draw and read back a known opaque pixel.
    const probe = document.createElement("canvas");
    probe.width = probe.height = 1;
    probe.getContext("2d")?.fillRect(0, 0, 1, 1);
    context.drawImage(probe, 0, 0);
    if (!context.getImageData(0, 0, 1, 1).data[3])
      throw new ImageReadError("浏览器无法读取照片像素");
    return true;
  } finally {
    canvas.width = canvas.height = 1;
  }
}

function checkFile(file: File) {
  if (!file.size) throw new ImageReadError("这张照片是空文件");
  if (file.size > MAX_IMAGE_BYTES) throw new Error(PHOTO_SIZE_ERROR);
}

export async function preparePhoto(file: File, options: PhotoOptions = {}) {
  checkFile(file);
  const source = await decodePhoto(file);
  if (
    "close" in source &&
    typeof OffscreenCanvas !== "undefined" &&
    typeof Worker !== "undefined"
  ) {
    // Reject invalid dimensions before transferring a potentially large bitmap.
    try {
      photoDimensions(source, options.panorama);
    } catch (error) {
      source.close();
      throw error;
    }
    // Transfer ownership without copying the decoded photo (including HEIC).
    // Only decode again if a worker took the bitmap but could not render it.
    try {
      const result = await runConverter({ source, options });
      if ("photo" in result) return result.photo;
    } catch {
      // Older WebViews can expose OffscreenCanvas but lack module workers.
    }
    if (!source.width) return renderPhoto(await decodePhoto(file), options);
  }
  return renderPhoto(source, options);
}

const conversionErrors = {
  empty: "图片中没有可见像素，请检查相册里的原图，或选择其他照片。",
  dimensions: "照片分辨率过大，请缩小后再试",
  size: "照片压缩后仍然过大，请换一张再试",
  decode: "无法读取这张照片，请检查文件是否完整，或换一张再试。",
};

async function runConverter(input: PhotoInput) {
  let worker: Worker | undefined;
  let timeout: number | undefined;
  try {
    worker = new Worker(new URL("./memoryPhoto.worker.ts", import.meta.url), {
      type: "module",
    });
    const converter = worker;
    return await new Promise<PhotoResult>((resolve, reject) => {
      timeout = window.setTimeout(
        () => reject(new ImageReadError("照片处理超时，请稍后重试。")),
        45000,
      );
      converter.onerror = converter.onmessageerror = (event: Event) => {
        event.preventDefault();
        reject(new ImageReadError(conversionErrors.decode));
      };
      converter.onmessage = (event: MessageEvent<PhotoResult>) =>
        resolve(event.data);
      converter.postMessage(input, "source" in input ? [input.source] : []);
    });
  } finally {
    window.clearTimeout(timeout);
    worker?.terminate();
  }
}

async function convertWithoutCanvas(file: File, maxSide: number) {
  try {
    const result = await runConverter({
      file,
      maxSide,
      maxPixels: MAX_PIXELS,
      maxBytes: MAX_COMPRESSED_BYTES,
    });
    if ("error" in result)
      throw new ImageReadError(conversionErrors[result.error]);
    // Only confirm that the browser can show the result. Reading the same
    // canvas again would reject a good image on affected phones.
    await loadImage(result.photo);
    return result.photo;
  } catch (error) {
    if (error instanceof ImageReadError) throw error;
    throw new ImageReadError(conversionErrors.decode);
  }
}

export async function prepareMemoryPhoto(file: File, maxSide: number) {
  checkFile(file);
  const options = { maxSide, preserveTransparency: true };
  try {
    for (const useBitmap of [true, false]) {
      const photo = useBitmap
        ? await preparePhoto(file, options)
        : await renderPhoto(await decodePhoto(file, false), options);
      if (photo.type === "image/jpeg") return photo;
      const preview = await loadImage(photo);
      if (!isTransparentPhoto(preview)) return photo;
    }
  } catch {
    // A browser decoder or canvas may throw instead of returning empty pixels.
  }
  return convertWithoutCanvas(file, maxSide);
}

export function photoDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("无法读取压缩后的照片"));
    reader.readAsDataURL(blob);
  });
}
