import { v2 as cloudinary } from 'cloudinary';
import httpStatus from 'http-status';
import mongoose from 'mongoose';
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

export const requireCloudinary = () => {
  if (!isConfigured) {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      'Cloudinary is not set up. Add its three keys to the .env file.',
    );
  }
};

/** Marks our uploads, so the cleanup never touches any other image. */
export const getImageTag = () => `portfolio-${mongoose.connection.name}`;

/** Uploads an image and returns its web address. */
export const uploadImage = (file: Buffer): Promise<string> => {
  requireCloudinary();

  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        { folder, resource_type: 'image', tags: [getImageTag()] },
        (error, result) => {
          if (result) return resolve(result.secure_url);
          console.error('Image upload failed:', error);
          reject(
            new AppError(
              httpStatus.BAD_GATEWAY,
              'The image could not be uploaded',
            ),
          );
        },
      )
      .end(file);
  });
};

/** `https://res.cloudinary.com/<cloud>/image/upload/v123/folder/name.png` → `folder/name` */
export const getPublicId = (url: string) => {
  const prefix = `https://res.cloudinary.com/${cloudName}/image/upload/`;
  if (!url.startsWith(prefix)) return null;

  return decodeURIComponent(url.slice(prefix.length))
    .replace(/^v\d+\//, '')
    .replace(/\.[^./]+$/, '');
};

/** Removes an image that was never shown. A failure is only logged. */
const deleteImage = async (url: string) => {
  try {
    const publicId = isConfigured ? getPublicId(url) : null;
    if (publicId)
      await cloudinary.uploader.destroy(publicId, { invalidate: true });
  } catch (error) {
    console.error('Could not delete the old image:', error);
  }
};

/**
 * Uploads the new image, if any, and removes it again when saving fails. A
 * replaced image stays for the backups, until the daily cleanup deletes it.
 */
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
