import { model, Schema } from 'mongoose';
import { z } from 'zod';
import toDatabaseFields from '../../utils/toDatabaseFields';
import { profileSchema } from './profile.validation';

type TProfile = z.infer<typeof profileSchema> & {
  _id: string;
  photo?: string;
  /** Set once a resume is uploaded. Also tells browsers when it changed. */
  resumeUpdatedAt?: Date;
};

// There is one profile, so it has a fixed id.
export const Profile = model<TProfile>(
  'profiles',
  new Schema<TProfile>(
    {
      _id: { type: String, default: 'profile' },
      ...toDatabaseFields(profileSchema),
      photo: String,
      resumeUpdatedAt: Date,
    },
    { timestamps: true },
  ),
);

type TStoredFile = { _id: string; data: Buffer };

// The resume is kept in the database, because Cloudinary blocks PDF files on
// free accounts by default.
export const StoredFile = model<TStoredFile>(
  'files',
  new Schema<TStoredFile>(
    {
      _id: { type: String, required: true },
      data: { type: Buffer, required: true },
    },
    { timestamps: true },
  ),
);
