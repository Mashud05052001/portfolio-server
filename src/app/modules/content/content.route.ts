import { Router } from 'express';
import createCrudRouter from '../../crud/createCrudRouter';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { Profile } from '../profile/profile.model';
import { getSections } from '../section/section.model';
import { contentModels, contentTypes } from './contentTypes';

const router = Router();

// Everything the website shows, in one request.
router.get(
  '/content',
  catchAsync(async (_req, res) => {
    const getList = async ([path, model]: (typeof contentModels)[number]) => [
      path,
      await model
        .find({ isDeleted: false })
        .sort('order _id')
        .select('-__v -isDeleted'),
    ];

    const [profile, sections, lists] = await Promise.all([
      Profile.findOne().select('-__v'),
      getSections(),
      Promise.all(contentModels.map(getList)),
    ]);

    sendResponse(res, 'Content is retrieved successfully', {
      profile,
      sections,
      ...Object.fromEntries(lists),
    });
  }),
);

contentModels.forEach(([path, model]) => {
  router.use(`/${path}`, createCrudRouter(contentTypes[path], model));
});

export const ContentRoutes = router;
