import { apiUpload } from "@/shared/lib/api";
import { API_BASE_URL } from "@/shared/lib/featureFlags";

/**
 * Image uploads, stored by the Django backend.
 *
 * WHY NOT supabase.storage
 *   Images used to go to Supabase Storage. With a Django backend there is no such service,
 *   so `supabase.storage` throws — which blocked member photos, product pictures and the
 *   registration photo. Files now go to `/api/v1/uploads/` and are served from the
 *   backend's own MEDIA_URL. Nothing extra to install locally, and the same code path works
 *   on cPanel.
 *
 * WHAT YOU GET BACK
 *   A `url` that is immediately usable in `<img src>` and stable — it does not expire, so
 *   it can be stored directly in the database (members.photo_url, products.image_url).
 *   `path` is the server-side location, useful for logging or later moving to another
 *   storage backend without touching the database.
 *
 * PRIVACY
 *   These URLs are unguessable, not private: the filename is a UUID, so possession of the
 *   link is the permission. That is the right trade for photographs and product images;
 *   if a photo ever needs to be genuinely private, the server has to stop serving
 *   MEDIA_ROOT directly and issue checked, expiring links instead.
 */

export type UploadBucket = "member-photos" | "product-images";

export type UploadedImage = {
  path: string;
  url: string;
  content_type: string;
  size: number;
  width: number;
  height: number;
  source_width: number;
  source_height: number;
};

const MAX_BYTES = 10 * 1024 * 1024;

/**
 * Shape rules, mirrored from the server.
 *
 * The server is authoritative — these exist so a member learns their photo is a landscape
 * crop or a 40 MB original *before* spending a minute uploading it. If the two ever drift,
 * the server wins and the user sees its message.
 */
const RULES = {
  "member-photos": { minSide: 200, aspectMin: 0.6, aspectMax: 1.05 },
  "product-images": { minSide: 160, aspectMin: 0.4, aspectMax: 2.5 },
} as const;

/** Read dimensions without uploading. Resolves to null if the browser cannot decode it. */
async function readDimensions(file: File): Promise<{ width: number; height: number } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return size;
  } catch {
    return null;
  }
}

/**
 * Check a file before sending. Returns an error message, or null when it looks acceptable.
 */
export async function validateImage(
  bucket: UploadBucket,
  file: File,
): Promise<string | null> {
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
    return "Choose a JPEG, PNG or WebP image.";
  }
  if (file.size > MAX_BYTES) {
    return `That image is ${(file.size / (1024 * 1024)).toFixed(1)} MB. The maximum is 10 MB.`;
  }

  const rules = RULES[bucket];
  const size = await readDimensions(file);
  if (!size) return null; // let the server decide; it decodes properly

  if (Math.min(size.width, size.height) < rules.minSide) {
    return `That image is ${size.width}×${size.height}. The shortest side must be at least ${rules.minSide} pixels.`;
  }

  const ratio = size.height ? size.width / size.height : 0;
  if (ratio < rules.aspectMin || ratio > rules.aspectMax) {
    return bucket === "member-photos"
      ? `A passport photograph is portrait or square. This image is ${size.width}×${size.height}.`
      : `That image's proportions (${ratio.toFixed(2)}) are too extreme.`;
  }

  return null;
}

/**
 * Upload one image.
 *
 * `anonymous` must stay true only for flows that run before sign-in (member registration).
 * Everything else sends the token so the request is attributable.
 */
export async function uploadImage(
  bucket: UploadBucket,
  file: File,
  opts: { anonymous?: boolean } = {},
): Promise<UploadedImage> {
  // Fail fast: a 40 MB landscape photo should not be uploaded just to be rejected.
  const problem = await validateImage(bucket, file);
  if (problem) throw new Error(problem);

  const form = new FormData();
  form.append("bucket", bucket);
  // The server sniffs the actual bytes; the filename here is only a hint.
  form.append("file", file, file.name || "upload");
  return apiUpload<UploadedImage>("/v1/uploads/", form, opts);
}

/**
 * Resolve a stored value to a displayable URL.
 *
 * Rows written before this change may hold a bare storage path instead of a full URL, so
 * this accepts either: an absolute URL is returned untouched, and a path is given the
 * media prefix. Existing data therefore keeps working without a backfill.
 */
export function resolveImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^https?:\/\//i.test(value) || value.startsWith("data:")) return value;

  // MEDIA_URL is served from the server root, not under /api, so strip that segment.
  // Uses the same resolved base as the API client, so the dev fallback applies too.
  const base = API_BASE_URL.replace(/\/api$/, "");

  return `${base}/media/${value.replace(/^\/+/, "")}`;
}
