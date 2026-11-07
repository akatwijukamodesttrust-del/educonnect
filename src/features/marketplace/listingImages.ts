import { supabase } from '../../lib/supabase';

export const MAX_IMAGES = 5;
export const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const BUCKET = 'listing-images';
const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const MAX_SIDE = 1600;

export function checkImageFile(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) {
    return `${file.name}: only JPEG, PNG and WebP pictures are allowed.`;
  }
  if (file.size > MAX_INPUT_BYTES) {
    return `${file.name}: the picture is larger than 15 MB.`;
  }
  return null;
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

// Re-encoding through a canvas shrinks the picture and drops EXIF data such as GPS location.
async function prepareImage(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`${file.name}: this picture could not be read.`);
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    throw new Error(`${file.name}: this picture could not be processed.`);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await canvasToBlob(canvas, quality);
    if (blob && blob.size <= MAX_OUTPUT_BYTES) return blob;
  }
  throw new Error(`${file.name}: the picture is too large even after shrinking.`);
}

export async function uploadListingImage(
  userId: string,
  listingId: string,
  file: File,
): Promise<string> {
  const blob = await prepareImage(file);
  const path = `${userId}/${listingId}/${crypto.randomUUID()}.jpg`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: 'image/jpeg', upsert: false });
  if (uploadError) {
    throw new Error(`${file.name}: upload failed (${uploadError.message}).`);
  }

  const { error: rpcError } = await supabase.rpc('add_listing_image', {
    p_listing: listingId,
    p_path: path,
  });
  if (rpcError) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw new Error(`${file.name}: ${rpcError.message}`);
  }

  return path;
}

export function listingImageUrl(path: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}