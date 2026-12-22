import { v2 as cloudinary } from 'cloudinary';
import httpStatus from 'http-status';
import mongoose from 'mongoose';
import AppError from '../../errors/AppError';
import { requireCloudinary } from '../../utils/image';
import { contentTypes } from '../content/contentTypes';

const { EJSON } = mongoose.mongo.BSON;

/** Daily backups are kept for about a month. */
export const BACKUPS_TO_KEEP = 30;

// Everything that is edited in the dashboard. Contact messages stay out,
// because they are other people's personal data.
const collections = [
  'profiles',
  'sections',
  'files',
  ...Object.values(contentTypes).map(({ collection }) => collection),
];

type TDocument = { _id: string | mongoose.Types.ObjectId };
type TBackup = Record<string, TDocument[]>;
type TStoredBackup = { public_id: string; created_at: string; bytes: number };

// Private files: only the API can open them, with its Cloudinary keys.
const FILE_KIND = { resource_type: 'raw', type: 'private' } as const;
const getFolder = () => `portfolio-backups/${mongoose.connection.name}/`;

const getCollection = (name: string) =>
  mongoose.connection.collection<TDocument>(name);

/** Cloudinary rejects with plain objects, so they get a clear message here. */
const ask = async <T>(request: Promise<T>): Promise<T> => {
  try {
    return await request;
  } catch (error) {
    console.error('Cloudinary failed:', error);
    throw new AppError(
      httpStatus.BAD_GATEWAY,
      'The backup storage did not answer. Try again in a moment.',
    );
  }
};

const listFiles = async (): Promise<TStoredBackup[]> => {
  requireCloudinary();
  const { resources } = await ask(
    cloudinary.api.resources({
      ...FILE_KIND,
      prefix: getFolder(),
      max_results: 100,
    }),
  );
  return (resources as TStoredBackup[]).sort((a, b) =>
    b.public_id.localeCompare(a.public_id),
  );
};

/** All backups, the newest first. */
export const listBackups = async () =>
  (await listFiles()).map(({ public_id, created_at, bytes }) => ({
    name: public_id.slice(getFolder().length),
    createdAt: created_at,
    bytes,
  }));

export const createBackup = async () => {
  requireCloudinary();
  const backup: TBackup = Object.fromEntries(
    await Promise.all(
      collections.map(async (name) => [
        name,
        await getCollection(name).find().toArray(),
      ]),
    ),
  );
  // Keeps ids, dates and the resume file exactly as they are.
  const data = Buffer.from(EJSON.stringify(backup, { relaxed: false }));
  const name = `${new Date().toISOString().replace(/[:.]/g, '-')}.json`;

  await ask(
    new Promise<void>((resolve, reject) => {
      cloudinary.uploader
        .upload_stream(
          { ...FILE_KIND, public_id: getFolder() + name },
          (error, result) => (result ? resolve() : reject(error)),
        )
        .end(data);
    }),
  );

  const old = (await listFiles()).slice(BACKUPS_TO_KEEP);
  if (old.length > 0) {
    await ask(
      cloudinary.api.delete_resources(
        old.map(({ public_id }) => public_id),
        FILE_KIND,
      ),
    );
  }
};

const readBackup = async (name: string): Promise<TBackup> => {
  const file = (await listFiles()).find(
    ({ public_id }) => public_id === getFolder() + name,
  );
  if (!file) {
    throw new AppError(httpStatus.NOT_FOUND, 'This backup is not found');
  }

  const url = cloudinary.utils.private_download_url(file.public_id, '', {
    ...FILE_KIND,
    expires_at: Math.floor(Date.now() / 1000) + 60,
  });
  const response = await ask(
    fetch(url).then((result) => {
      if (!result.ok) throw new Error(`Status ${result.status}`);
      return result.text();
    }),
  );
  return EJSON.parse(response, { relaxed: false }) as TBackup;
};

/** Brings all content back to a backup, after saving how it is now. */
export const restoreBackup = async (name: string) => {
  const backup = await readBackup(name);
  if (!backup.profiles?.length) {
    throw new AppError(httpStatus.BAD_REQUEST, 'This backup is empty');
  }
  await createBackup();

  for (const collection of collections) {
    const items = backup[collection];
    // A kind of content that is newer than the backup stays as it is.
    if (!items) continue;

    if (items.length > 0) {
      await getCollection(collection).bulkWrite(
        items.map((item) => ({
          replaceOne: {
            filter: { _id: item._id },
            replacement: item,
            upsert: true,
          },
        })),
      );
    }
    await getCollection(collection).deleteMany({
      _id: { $nin: items.map(({ _id }) => _id) },
    });
  }
};

/** The text of all current content, to look for image addresses in it. */
export const getContentText = async () => {
  const lists = await Promise.all(
    collections
      .filter((name) => name !== 'files')
      .map((name) => getCollection(name).find().toArray()),
  );
  return JSON.stringify(lists);
};
