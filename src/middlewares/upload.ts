import multerPkg from 'multer';
import { Request } from 'express';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export const imageFileFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: multerPkg.FileFilterCallback
) => {
  if (ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    cb(Object.assign(new Error('Only JPEG, PNG, WEBP, and GIF images are allowed'), { statusCode: 400 }));
  }
};

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024;

const storage = multerPkg.memoryStorage();

export const upload = multerPkg({
  storage,
  limits: { fileSize: MAX_UPLOAD_SIZE_BYTES },
  fileFilter: imageFileFilter,
});
