/**
 * Kompres foto di browser sebelum diunggah.
 *
 * Foto HP biasanya 3–8 MB dengan resolusi jauh melebihi kebutuhan cetak.
 * Di lembar A4 foto tampil 2 kolom (±88 mm lebar), jadi 1800 px sisi terpanjang
 * masih ≈ 520 DPI — tetap tajam saat dicetak, tapi file jauh lebih kecil
 * sehingga proses kirim lembar kerja tidak lama.
 */
const MAX_DIMENSION = 1800;
const JPEG_QUALITY = 0.88;
/** File kecil tidak perlu di-encode ulang. */
const SKIP_BELOW_BYTES = 400 * 1024;

export async function compressPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  // HEIC/HEIF belum bisa didekode canvas di semua browser: kirim apa adanya.
  if (file.type === "image/heic" || file.type === "image/heif") return file;
  if (file.size <= SKIP_BELOW_BYTES) return file;

  try {
    // imageOrientation: foto HP menyimpan rotasi di EXIF; tanpa ini hasilnya
    // bisa miring saat dicetak.
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return file;
    }
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY);
    });

    // Kalau hasilnya tidak lebih kecil (mis. foto sudah terkompres), pakai aslinya.
    if (!blob || blob.size >= file.size) return file;

    const name = file.name.replace(/\.[^.]+$/, "") || "foto";
    return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  } catch {
    return file;
  }
}
