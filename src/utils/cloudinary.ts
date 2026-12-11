import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';

let isConfigured = false;

const ensureCloudinaryConfig = () => {
  if (isConfigured) return;

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw Object.assign(
      new Error(
        'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.'
      ),
      { statusCode: 500 }
    );
  }

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  isConfigured = true;
};

export const uploadBufferToCloudinary = (
  buffer: Buffer,
  folder = 'rentnest/properties'
): Promise<UploadApiResponse> => {
  ensureCloudinaryConfig();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        transformation: [{ quality: 'auto', fetch_format: 'auto' }],
      },
      (error, result) => {
        if (error || !result) {
          return reject(
            Object.assign(
              new Error(error?.message || 'Image upload to Cloudinary failed'),
              { statusCode: 502 }
            )
          );
        }
        resolve(result);
      }
    );

    stream.end(buffer);
  });
};
