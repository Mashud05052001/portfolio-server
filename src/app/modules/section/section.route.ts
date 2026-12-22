import { Router } from 'express';
import auth from '../../middleware/auth';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { getSections, saveSections } from './section.model';
import { sectionsSchema } from './section.validation';

const router = Router();

router.get(
  '/',
  catchAsync(async (_req, res) => {
    const sections = await getSections();
    sendResponse(res, 'Sections are retrieved successfully', sections);
  }),
);

// Saves titles, texts, visibility and order together.
router.put(
  '/',
  auth,
  catchAsync(async (req, res) => {
    await saveSections(sectionsSchema.parse(req.body));
    const sections = await getSections();
    sendResponse(res, 'Sections are updated successfully', sections);
  }),
);

export const SectionRoutes = router;
