import { RequestHandler, Router } from 'express';
import httpStatus from 'http-status';
import { Model } from 'mongoose';
import { z } from 'zod';
import AppError from '../errors/AppError';
import auth from '../middleware/auth';
import { imageForm } from '../middleware/fileUpload';
import catchAsync from '../utils/catchAsync';
import { saveWithImage } from '../utils/image';
import sendResponse from '../utils/sendResponse';
import { createSlug } from '../utils/slug';
import { TContentType, TItem } from './createItemModel';

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).catch(1),
  limit: z.coerce.number().int().min(1).max(100).catch(10),
  // One or more field names, such as "order" or "-createdAt,title".
  sort: z
    .string()
    .regex(/^-?\w+(,-?\w+)*$/)
    .catch('order'),
});

const orderSchema = z.object({
  ids: z.array(z.string(), 'Send the ids in their new order'),
});

/** Creates all routes of one content type, including restore and reorder. */
const createCrudRouter = (
  { name, schema, hasImage, hasPage }: TContentType,
  items: Model<TItem>,
) => {
  const router = Router();
  const readBody: RequestHandler[] = hasImage ? imageForm : [];

  const findItem = async (id: unknown, isDeleted: boolean) => {
    const item = await items.findById(id);
    if (!item) {
      throw new AppError(httpStatus.NOT_FOUND, `${name} is not found`);
    }
    if (item.isDeleted !== isDeleted) {
      throw new AppError(
        isDeleted ? httpStatus.BAD_REQUEST : httpStatus.NOT_FOUND,
        isDeleted ? `${name} is not deleted` : `${name} is deleted`,
      );
    }
    return item;
  };

  const getNextOrder = async () => {
    const last = await items.findOne().sort('-order');
    return (last?.order ?? 0) + 1;
  };

  router.get(
    '/',
    // Deleted items are for the admin only.
    (req, res, next) =>
      req.query.isDeleted === 'true' ? auth(req, res, next) : next(),
    catchAsync(async (req, res) => {
      const { page, limit, sort } = listQuerySchema.parse(req.query);
      const filter = { isDeleted: req.query.isDeleted === 'true' };
      const skip = (page - 1) * limit;

      const [data, totalData] = await Promise.all([
        items
          .find(filter)
          // Items with the same order keep a fixed place.
          .sort(`${sort.replaceAll(',', ' ')} _id`)
          .skip(skip)
          .limit(limit),
        items.countDocuments(filter),
      ]);

      sendResponse(res, `${name} list is retrieved successfully`, {
        data,
        meta: {
          totalData,
          limit,
          page,
          skip,
          totalPage: Math.ceil(totalData / limit),
        },
      });
    }),
  );

  router.get(
    '/:id',
    catchAsync(async (req, res) => {
      const item = await findItem(req.params.id, false);
      sendResponse(res, `${name} is retrieved successfully`, item);
    }),
  );

  router.post(
    '/',
    auth,
    ...readBody,
    catchAsync(async (req, res) => {
      const data = schema.parse(req.body);
      if (hasImage && !req.file) {
        throw new AppError(httpStatus.BAD_REQUEST, 'Image is required');
      }

      const order = await getNextOrder();
      const slug = hasPage
        ? await createSlug(String(data.title), async (value) =>
            Boolean(await items.exists({ slug: value })),
          )
        : undefined;
      const item = await saveWithImage(req.file, (image) =>
        items.create({ ...data, ...image, order, slug }),
      );
      sendResponse(res, `${name} is created successfully`, item);
    }),
  );

  // Saves the order after dragging. The list must hold every item once, so an
  // outdated page can't mix up the order.
  router.patch(
    '/order',
    auth,
    catchAsync(async (req, res) => {
      const { ids } = orderSchema.parse(req.body);
      const current = await items.find({ isDeleted: false }).select('_id');
      const isComplete =
        ids.length === current.length &&
        current.every((item) => ids.includes(item.id));
      if (!isComplete) {
        throw new AppError(
          httpStatus.CONFLICT,
          'The list has changed. Reload the page and try again.',
        );
      }

      if (ids.length > 0) {
        await items.bulkWrite(
          ids.map((id, index) => ({
            updateOne: { filter: { _id: id }, update: { order: index + 1 } },
          })),
        );
      }
      sendResponse(res, `${name} order is saved successfully`);
    }),
  );

  router.patch(
    '/:id',
    auth,
    ...readBody,
    catchAsync(async (req, res) => {
      const data = schema.partial().parse(req.body);
      if (!req.file && Object.keys(data).length === 0) {
        throw new AppError(
          httpStatus.BAD_REQUEST,
          'There is nothing to update',
        );
      }

      const item = await findItem(req.params.id, false);
      await saveWithImage(req.file, (image) =>
        item.set({ ...data, ...image }).save(),
      );
      sendResponse(res, `${name} is updated successfully`, item);
    }),
  );

  router.delete(
    '/:id',
    auth,
    catchAsync(async (req, res) => {
      const item = await findItem(req.params.id, false);
      await item.set({ isDeleted: true }).save();
      sendResponse(res, `${name} is deleted successfully`, item);
    }),
  );

  // Only for deleted items, so nothing visible is lost by one wrong click.
  router.delete(
    '/:id/forever',
    auth,
    catchAsync(async (req, res) => {
      const item = await findItem(req.params.id, true);
      await item.deleteOne();
      sendResponse(res, `${name} is deleted forever`);
    }),
  );

  router.patch(
    '/:id/restore',
    auth,
    catchAsync(async (req, res) => {
      const item = await findItem(req.params.id, true);
      // It returns at the end, because its old place may be taken.
      await item.set({ isDeleted: false, order: await getNextOrder() }).save();
      sendResponse(res, `${name} is restored successfully`, item);
    }),
  );

  return router;
};

export default createCrudRouter;
