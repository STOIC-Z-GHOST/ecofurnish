// Browser only. Guests and demo mode can't put files in the shop's storage, so
// a photo they pick is shrunk here and kept as a data address inside their own
// private copy. It is never uploaded anywhere.

const TYPES = ["image/jpeg", "image/png", "image/webp"];

// Tried in order until the result is small enough: biggest and best first.
const ATTEMPTS: [edge: number, quality: number][] = [
  [1600, 0.82],
  [1280, 0.74],
  [1024, 0.66],
  [800, 0.6],
  [640, 0.55],
];

async function load(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; done: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file);
      return { source: bmp, width: bmp.width, height: bmp.height, done: () => bmp.close() };
    } catch {
      // fall through to the <img> route (some browsers can't decode every type this way)
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("That file couldn't be read as a photo.");
  }
}

/** Shrinks a chosen photo to a JPEG data address no longer than maxChars. */
export async function shrinkPhoto(file: File, maxChars: number): Promise<string> {
  if (!TYPES.includes(file.type)) throw new Error("Please choose a JPEG, PNG or WebP photo.");
  const img = await load(file);
  try {
    if (!img.width || !img.height) throw new Error("That file couldn't be read as a photo.");
    for (const [edge, quality] of ATTEMPTS) {
      const scale = Math.min(1, edge / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("This browser can't shrink photos.");
      ctx.fillStyle = "#ffffff"; // a PNG with see-through parts would otherwise turn black
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img.source, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", quality);
      if (data.length <= maxChars) return data;
    }
    throw new Error("That photo is too detailed to keep in a demo. Try a simpler or smaller one.");
  } finally {
    img.done();
  }
}
