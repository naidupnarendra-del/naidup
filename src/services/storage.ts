import {
  deleteObject,
  getDownloadURL,
  ref,
  uploadBytesResumable,
} from 'firebase/storage';
import { auth, storage } from './firebase';

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const DOC_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_DOC_BYTES = 10 * 1024 * 1024;

export type StorageBucket = 'product-images' | 'business-logos' | 'avatars' | 'documents';

export function validateBusinessFile(bucket: StorageBucket, file: File): void {
  const allowedTypes = bucket === 'documents' ? DOC_TYPES : IMAGE_TYPES;
  const maxBytes = bucket === 'documents' ? MAX_DOC_BYTES : MAX_IMAGE_BYTES;

  if (!allowedTypes.includes(file.type)) {
    throw new Error(
      bucket === 'documents'
        ? 'Unsupported document format. Allowed: PDF, JPG, PNG.'
        : 'Unsupported image format. Allowed: JPG, PNG, WebP.'
    );
  }
  if (file.size <= 0 || file.size > maxBytes) {
    throw new Error(`File size must be between 1 byte and ${Math.round(maxBytes / (1024 * 1024))} MB.`);
  }
}

export async function deleteBusinessFileByUrl(fileUrl: string | null | undefined): Promise<void> {
  if (!fileUrl || !fileUrl.includes('firebasestorage')) return;
  try {
    const oldRef = ref(storage, fileUrl);
    await deleteObject(oldRef);
  } catch {
    // Ignore already-deleted or cross-path objects
  }
}

export async function uploadBusinessFile(params: {
  bucket: StorageBucket;
  businessId: string;
  file: File;
  previousUrl?: string | null;
  onProgress?: (percent: number) => void;
}): Promise<string> {
  const { bucket, businessId, file, previousUrl, onProgress } = params;

  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in before uploading files.');
  }
  if (!user.emailVerified) {
    throw new Error('Please verify your email address before uploading files.');
  }

  validateBusinessFile(bucket, file);

  const ext = EXT_BY_MIME[file.type] || 'bin';
  // Owner-isolated Storage path matching storage.rules
  const filePath = `users/${user.uid}/${bucket}/${businessId}/${crypto.randomUUID()}.${ext}`;
  const storageRef = ref(storage, filePath);

  const downloadUrl = await new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(storageRef, file, {
      contentType: file.type,
      cacheControl: 'public,max-age=31536000',
    });

    task.on(
      'state_changed',
      (snapshot) => {
        if (onProgress && snapshot.totalBytes > 0) {
          onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
        }
      },
      (error) => {
        const code = (error as { code?: string }).code;
        if (code === 'storage/unauthorized') {
          reject(
            new Error(
              'Firebase Storage blocked the upload because the bucket is in production mode. Publish the storage.rules policy in Firebase Console → Storage → Rules (see Setup Guide).'
            )
          );
          return;
        }
        if (code === 'storage/quota-exceeded') {
          reject(new Error('Firebase Storage quota exceeded for this project.'));
          return;
        }
        reject(error instanceof Error ? error : new Error('Failed to upload file to Firebase Storage.'));
      },
      () => {
        getDownloadURL(task.snapshot.ref)
          .then((url) => {
            if (url.length > 500) {
              reject(new Error('Uploaded file URL exceeded maximum allowed length.'));
              return;
            }
            resolve(url);
          })
          .catch(reject);
      }
    );
  });

  if (previousUrl && previousUrl !== downloadUrl) {
    await deleteBusinessFileByUrl(previousUrl);
  }

  return downloadUrl;
}
