// src/utils/comprimirImagen.ts
// Reduce una foto del celular (4–8 MB) a ~200–400 KB antes de subirla. Si algo falla, devuelve la original.
export async function comprimirImagen(file: File, maxLado = 1600, calidad = 0.75): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as any);
    const esc = Math.min(1, maxLado / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * esc));
    const h = Math.max(1, Math.round(bmp.height * esc));
    const canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) { bmp.close?.(); return file; }
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, "image/jpeg", calidad));
    canvas.width = canvas.height = 0; // libera memoria (importante en celulares con poca RAM)
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}