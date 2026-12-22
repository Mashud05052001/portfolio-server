import { RequestHandler } from 'express';
import httpStatus from 'http-status';
import multer from 'multer';
import AppError from '../errors/AppError';
import catchAsync from '../utils/catchAsync';

const MAX_FILE_BYTES = 3 * 1024 * 1024;

// The file stays in memory until everything is checked, so a rejected request
// never reaches Cloudinary or the database.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1 },
}).single('file');

// These check the first bytes, because a file's name and type can be faked.
const isImage = (file: Buffer) => {
  const isPng = file.subarray(0, 8).toString('hex') === '89504e470d0a1a0a';
  const isJpeg = file.subarray(0, 3).toString('hex') === 'ffd8ff';
  const isWebp =
    file.subarray(0, 4).toString() === 'RIFF' &&
    file.subarray(8, 12).toString() === 'WEBP';

  return isPng || isJpeg || isWebp;
};
const isPdf = (file: Buffer) => file.subarray(0, 5).toString() === '%PDF-';

const checkFile = (
  isAllowed: (file: Buffer) => boolean,
  message: string,
): RequestHandler => {
  return (req, _res, next) => {
    if (req.file && !isAllowed(req.file.buffer)) {
      throw new AppError(httpStatus.BAD_REQUEST, message);
    }
    next();
  };
};

const requireFile: RequestHandler = (req, _res, next) => {
  if (!req.file) throw new AppError(httpStatus.BAD_REQUEST, 'Choose a file');
  next();
};

const readFormData = catchAsync(async (req, _res, next) => {
  if (req.is('multipart/form-data')) {
    try {
      req.body = JSON.parse(req.body.data ?? '{}');
    } catch {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        'The form data could not be read',
      );
    }
  }
  next();
});

const checkImage = checkFile(
  isImage,
  'The image must be a PNG, JPG or WebP file',
);

/** Reads a form with an image in `file` and the other fields as JSON in `data`. */
export const imageForm = [upload, checkImage, readFormData];

/** Reads a form that holds one image in `file`. */
export const imageFile = [upload, checkImage, requireFile];

/** Reads a form that holds one PDF in `file`. */
export const pdfFile = [
  upload,
  checkFile(isPdf, 'The file must be a PDF'),
  requireFile,
];
