import { v2 as cloudinary } from 'cloudinary';
import { model, Schema } from 'mongoose';
import { getImageTag, getPublicId } from '../../utils/image';
import { BACKUPS_TO_KEEP, getContentText } from './backup.service';

// Longer than the backups are kept, so a restored backup never misses one.
const DAYS_UNTIL_DELETION = BACKUPS_TO_KEEP + 5;
const DAY_MS = 24 * 60 * 60 * 1000;

/** When an image was first seen without any content that shows it. */
const UnusedImage = model<{ _id: string; since: Date }>(
  'unusedimages',
  new Schema({
    _id: { type: String, required: true },
    since: { type: Date, required: true },
  }),
);

/**
 * Deletes images that no content has used for over a month. It only looks at
 * images uploaded by this API for this database.
 */
export const cleanImages = async () => {
  const [{ resources }, text, unused] = await Promise.all([
    cloudinary.api.resources_by_tag(getImageTag(), { max_results: 500 }),
    getContentText(),
    UnusedImage.find(),
  ]);

  const urls = text.match(/https:\/\/res\.cloudinary\.com\/[^"\\\s<>]+/g) ?? [];
  const used = new Set(urls.map(getPublicId));
  const since = new Map(unused.map((image) => [image._id, image.since]));
  const now = Date.now();

  for (const { public_id: id } of resources as { public_id: string }[]) {
    const unusedSince = since.get(id);
    if (used.has(id)) {
      if (unusedSince) await UnusedImage.deleteOne({ _id: id });
    } else if (!unusedSince) {
      await UnusedImage.create({ _id: id, since: new Date(now) });
    } else if (now - unusedSince.getTime() > DAYS_UNTIL_DELETION * DAY_MS) {
      await cloudinary.uploader.destroy(id, { invalidate: true });
      await UnusedImage.deleteOne({ _id: id });
    }
  }
};
