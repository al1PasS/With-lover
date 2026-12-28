import { renderPhoto, type PhotoOptions } from "./photoRender";

// One file per worker. The recovery path intentionally bypasses the native
// decoder and canvas: even a successful draw can return empty pixels.
type Input = {
  file: File;
  maxSide: number;
  maxBytes: number;
  maxPixels: number;
};
export type PhotoInput = Input | { source: ImageBitmap; options: PhotoOptions };
type Failure = "empty" | "dimensions" | "size" | "decode";
export type PhotoResult = { photo: Blob } | { error: Failure };

function checkSize(width: number, height: number, limit: number) {
  if (!(width > 0 && height > 0 && width * height <= limit))
    throw new RangeError("dimensions");
}

async function decodeHeif(bytes: Uint8Array, limit: number) {
  const { default: init } =
    await import("libheif-js/libheif-wasm/libheif-bundle.mjs");
  const lib = await init();
  const decoder = new lib.HeifDecoder();
  const images = decoder.decode(bytes);
  try {
    const image = images.find((entry) => entry.is_primary()) ?? images[0];
    const width = image.get_width(),
      height = image.get_height();
    checkSize(width, height, limit);
    return await new Promise<ImageData>((resolve, reject) => {
      image.display(new ImageData(width, height), (result) =>
        result ? resolve(result) : reject(new Error("decode")),
      );
    });
  } finally {
    for (const image of images) image.free();
  }
}

async function decode(file: File, limit: number) {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  // A mobile picker may retain the old extension after cropping.
  const { imageSize } = await import("image-size");
  const { width, height, type } = imageSize(bytes);
  checkSize(width, height, limit);
  switch (type) {
    case "jpg": {
      const { default: jpeg } = await import("@jsquash/jpeg/decode.js");
      return jpeg(buffer, { preserveOrientation: true });
    }
    case "png":
      return (await import("@jsquash/png/decode.js")).default(buffer);
    case "webp":
      return (await import("@jsquash/webp/decode.js")).default(buffer);
    case "heic":
    case "heif":
    case "avif":
      return decodeHeif(bytes, limit);
    default:
      throw new Error("decode");
  }
}

async function convert({
  file,
  maxPixels,
  maxSide,
  maxBytes,
}: Input): Promise<PhotoResult> {
  const source = await decode(file, maxPixels);
  checkSize(source.width, source.height, maxPixels);
  let scale = Math.min(1, maxSide / Math.max(source.width, source.height));
  for (let attempt = 0; attempt < 5; attempt++) {
    let pixels = source;
    if (scale < 1) {
      const { default: resize } = await import("@jsquash/resize");
      pixels = await resize(source, {
        width: Math.max(1, Math.round(source.width * scale)),
        height: Math.max(1, Math.round(source.height * scale)),
      });
    }
    let visible = false,
      alpha = false;
    for (let i = 3; i < pixels.data.length && !(visible && alpha); i += 4) {
      if (pixels.data[i] > 0) visible = true;
      if (pixels.data[i] < 255) alpha = true;
    }
    if (!visible) return { error: "empty" };
    let output: ArrayBuffer;
    if (alpha) {
      const { default: png } = await import("@jsquash/png/encode.js");
      output = await png(pixels);
    } else {
      const { default: jpeg } = await import("@jsquash/jpeg/encode.js");
      output = await jpeg(pixels, { quality: 86 });
    }
    if (output.byteLength > 0 && output.byteLength <= maxBytes)
      return {
        photo: new Blob([output], { type: alpha ? "image/png" : "image/jpeg" }),
      };
    scale *= 0.75;
  }
  return { error: "size" };
}

self.onmessage = async ({ data }: MessageEvent<PhotoInput>) => {
  try {
    if ("source" in data) {
      self.postMessage({ photo: await renderPhoto(data.source, data.options) });
    } else {
      self.postMessage(await convert(data));
    }
  } catch (error) {
    self.postMessage({
      error:
        error instanceof RangeError && error.message === "dimensions"
          ? "dimensions"
          : "decode",
    });
  }
};
