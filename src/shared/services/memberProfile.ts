import { uploadImage, resolveImageUrl } from "./uploads";

/**
 * Upload a member's profile picture.
 *
 * Returns a stable URL, which is what `members.photo_url` stores and what `<img src>` needs.
 * The old Supabase version uploaded to a private bucket and then minted a one-year signed
 * URL; files are now stored by the Django backend and served from MEDIA_URL, so there is
 * nothing to renew.
 */
export async function uploadMemberPhoto(
  memberId: string,
  _userId: string,
  file: File,
): Promise<string> {
  const uploaded = await uploadImage("member-photos", file);
  return uploaded.url;
}

/**
 * Kept for callers that hold a previously stored value.
 *
 * Signed URLs used to expire after a year, so readers refreshed them. These URLs do not
 * expire, so the only work left is turning a legacy bare path into an absolute URL.
 */
export async function refreshMemberPhotoUrl(existingUrl: string): Promise<string> {
  return resolveImageUrl(existingUrl) ?? existingUrl;
}
