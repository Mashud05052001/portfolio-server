import { v2 as cloudinary } from 'cloudinary';
import httpStatus from 'http-status';
import config from '../config';
import AppError from '../errors/AppError';

const { cloudName, apiKey, apiSecret, folder } = config.cloudinary;
const isConfigured = Boolean(cloudName && apiKey && apiSecret);

if (isConfigured) {
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });
}

/** Uploads an image and returns its web address. */
export const uploadImage = (file: Buffer): Promise<string> => {
  if (!isConfigured) {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      'Image upload is not set up. Add the Cloudinary keys to the .env file.',
    );
  }

  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream({ folder, resource_type: 'image' }, (error, result) => {
        if (result) return resolve(result.secure_url);
        console.error('Image upload failed:', error);
        reject(
          new AppError(
            httpStatus.BAD_GATEWAY,
            'The image could not be uploaded',
          ),
        );
      })
      .end(file);
  });
};

/** `https://res.cloudinary.com/<cloud>/image/upload/v123/folder/name.png` → `folder/name` */
const getPublicId = (url: string) => {
  const prefix = `https://res.cloudinary.com/${cloudName}/image/upload/`;
  if (!url.startsWith(prefix)) return null;

  return decodeURIComponent(url.slice(prefix.length))
    .replace(/^v\d+\//, '')
    .replace(/\.[^./]+$/, '');
};

/** Removes an image we no longer use. A failure is logged, because the save already worked. */
export const deleteImage = async (url: string) => {
  try {
    const publicId = isConfigured ? getPublicId(url) : null;
    if (publicId)
      await cloudinary.uploader.destroy(publicId, { invalidate: true });
  } catch (error) {
    console.error('Could not delete the old image:', error);
  }
};

/** Uploads the new image, if any, and removes it again when saving fails. */
export const saveWithImage = async <T>(
  file: Express.Multer.File | undefined,
  save: (image: { image?: string }) => Promise<T>,
) => {
  if (!file) return save({});

  const image = await uploadImage(file.buffer);
  try {
    return await save({ image });
  } catch (error) {
    await deleteImage(image);
    throw error;
  }
};
