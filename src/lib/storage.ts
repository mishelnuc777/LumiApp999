import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';

const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const extensionFromType = (mimeType: string): 'jpg' | 'png' | 'webp' => {
  if (mimeType === 'image/png') return 'png';
  if (mimeType === 'image/webp') return 'webp';
  return 'jpg';
};

/**
 * Uploads a user image to Firebase Storage with strict validation.
 * - allowed types: jpeg/png/webp
 * - max size: 5MB
 * - file name: userId_timestamp.ext
 */
export async function uploadUserImage(
  file: File,
  userId: string,
  bucketFolder: 'profiles' | 'covers',
): Promise<string> {
  console.log('[uploadUserImage] uploading file:', {
    name: file.name,
    type: file.type,
    size: file.size,
    userId,
    bucketFolder,
  });
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error('Formato inválido. Usa JPG, PNG o WEBP.');
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    throw new Error('La imagen supera el límite de 5MB.');
  }

  const timestamp = Date.now();
  const ext = extensionFromType(file.type);
  const objectPath = `${bucketFolder}/${userId}_${timestamp}.${ext}`;
  const storageRef = ref(storage, objectPath);

  await uploadBytes(storageRef, file, { contentType: file.type });
  const url = await getDownloadURL(storageRef);
  console.log('[uploadUserImage] download url:', url);
  return url;
}
