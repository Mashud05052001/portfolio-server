import { Router } from 'express';
import httpStatus from 'http-status';
import AppError from '../../errors/AppError';
import auth from '../../middleware/auth';
import { imageFile, pdfFile } from '../../middleware/fileUpload';
import catchAsync from '../../utils/catchAsync';
import { deleteImage, saveWithImage } from '../../utils/image';
import sendResponse from '../../utils/sendResponse';
import { Profile, StoredFile } from './profile.model';
import { profileSchema } from './profile.validation';

const RESUME_ID = 'resume';

const findProfile = async () => {
  const profile = await Profile.findOne();
  if (!profile) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      'The profile is empty. Fill in its text first.',
    );
  }
  return profile;
};

const router = Router();

router.get(
  '/',
  catchAsync(async (_req, res) => {
    sendResponse(res, 'Profile is retrieved successfully', await findProfile());
  }),
);

router.patch(
  '/',
  auth,
  catchAsync(async (req, res) => {
    const profile = await Profile.findOne();
    // The first save needs every required field, later ones only the changes.
    const data = profile
      ? profileSchema.partial().parse(req.body)
      : profileSchema.parse(req.body);

    const saved = await (profile ?? new Profile()).set(data).save();
    sendResponse(res, 'Profile is updated successfully', saved);
  }),
);

router.put(
  '/photo',
  auth,
  imageFile,
  catchAsync(async (req, res) => {
    const profile = await findProfile();
    const oldPhoto = profile.photo;
    await saveWithImage(req.file, ({ image }) =>
      profile.set({ photo: image }).save(),
    );
    if (oldPhoto) await deleteImage(oldPhoto);
    sendResponse(res, 'Photo is updated successfully', profile);
  }),
);

router.put(
  '/resume',
  auth,
  pdfFile,
  catchAsync(async (req, res) => {
    const profile = await findProfile();
    await StoredFile.findByIdAndUpdate(
      RESUME_ID,
      { data: req.file?.buffer },
      { upsert: true },
    );
    await profile.set({ resumeUpdatedAt: new Date() }).save();
    sendResponse(res, 'Resume is updated successfully', profile);
  }),
);

router.get(
  '/resume',
  catchAsync(async (_req, res) => {
    const [profile, file] = await Promise.all([
      findProfile(),
      StoredFile.findById(RESUME_ID),
    ]);
    if (!file) {
      throw new AppError(httpStatus.NOT_FOUND, 'No resume is uploaded yet');
    }

    res.attachment(`${profile.name.replace(/\s+/g, '-')}-Resume.pdf`);
    // Opens in the browser instead of downloading, and keeps the file name.
    const disposition = String(res.get('Content-Disposition'));
    res.set({
      'Content-Disposition': disposition.replace('attachment', 'inline'),
      'Cache-Control': 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(file.data);
  }),
);

export const ProfileRoutes = router;
