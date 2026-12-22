import { Router } from 'express';
import httpStatus from 'http-status';
import { z } from 'zod';
import config from '../../config';
import AppError from '../../errors/AppError';
import auth from '../../middleware/auth';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { createBackup, listBackups, restoreBackup } from './backup.service';
import { cleanImages } from './cleanImages';

const router = Router();

// Vercel calls this once a day (see vercel.json) and sends the secret along.
router.get(
  '/daily',
  catchAsync(async (req, res) => {
    const { cronSecret } = config;
    if (!cronSecret || req.get('authorization') !== `Bearer ${cronSecret}`) {
      throw new AppError(httpStatus.UNAUTHORIZED, 'Please log in first');
    }

    await createBackup();
    await cleanImages();
    sendResponse(res, 'Backup is created successfully');
  }),
);

router.get(
  '/',
  auth,
  catchAsync(async (_req, res) => {
    const backups = await listBackups();
    sendResponse(res, 'Backups are retrieved successfully', backups);
  }),
);

router.post(
  '/',
  auth,
  catchAsync(async (_req, res) => {
    await createBackup();
    sendResponse(res, 'Backup is created successfully');
  }),
);

router.post(
  '/restore',
  auth,
  catchAsync(async (req, res) => {
    const { name } = z
      .object({ name: z.string('Choose a backup') })
      .parse(req.body);
    await restoreBackup(name);
    sendResponse(res, 'Backup is restored successfully');
  }),
);

export const BackupRoutes = router;
