import { model, Schema } from 'mongoose';
import { ZodObject } from 'zod';
import toDatabaseFields from '../utils/toDatabaseFields';

/** Fields every item has, whatever its type. */
export type TItem = {
  order: number;
  image?: string;
  /** The end of its page address. It stays the same when the title changes. */
  slug?: string;
  isDeleted: boolean;
};

export type TContentType = {
  /** Used in messages, such as "Blog is created successfully". */
  name: string;
  collection: string;
  schema: ZodObject;
  hasImage?: boolean;
  /** Has its own page on the website, with an address made from its title. */
  hasPage?: boolean;
};

const createItemModel = ({
  collection,
  schema,
  hasImage,
  hasPage,
}: TContentType) =>
  model<TItem>(
    collection,
    new Schema<TItem>(
      {
        ...toDatabaseFields(schema),
        ...(hasImage && { image: { type: String, required: true } }),
        ...(hasPage && { slug: { type: String } }),
        order: { type: Number, required: true },
        isDeleted: { type: Boolean, default: false },
      },
      { timestamps: true },
    ),
  );

export default createItemModel;
