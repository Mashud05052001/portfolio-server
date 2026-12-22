import mongoose from 'mongoose';
import content from '../seed/content.json';
import config from './app/config';
import {
  contentModels,
  contentTypes,
} from './app/modules/content/contentTypes';
import { Profile } from './app/modules/profile/profile.model';
import { profileSchema } from './app/modules/profile/profile.validation';
import {
  hasSavedSections,
  saveSections,
} from './app/modules/section/section.model';
import {
  defaultSections,
  sectionsSchema,
} from './app/modules/section/section.validation';
import { createSlug } from './app/utils/slug';

// Fills an empty database with the starting content. Anything that already has
// content is left alone, so running this twice is safe.

const report = (name: string, isAdded: boolean) =>
  console.log(`${name}: ${isAdded ? 'added' : 'already has content, skipped'}`);

const seedProfile = async () => {
  const isEmpty = !(await Profile.exists({}));
  if (isEmpty) {
    const { photo, ...profile } = content.profile;
    await Profile.create({ ...profileSchema.parse(profile), photo });
  }
  report('Profile', isEmpty);
};

const seedSections = async () => {
  const isEmpty = !(await hasSavedSections());
  if (isEmpty) {
    const texts: Record<string, object> = content.sections;
    await saveSections(
      sectionsSchema.parse(
        defaultSections.map((section) => ({
          ...section,
          ...texts[section.id],
        })),
      ),
    );
  }
  report('Sections', isEmpty);
};

type TSeedItem = { image?: string; title?: string };

const seedList = async ([path, model]: (typeof contentModels)[number]) => {
  const { name, schema, hasPage } = contentTypes[path];
  const isEmpty = !(await model.exists({}));
  if (isEmpty) {
    const items: TSeedItem[] = content[path as keyof typeof content] as never;
    for (const [index, item] of items.entries()) {
      await model.create({
        ...schema.parse(item),
        image: item.image,
        order: index + 1,
        ...(hasPage && {
          slug: await createSlug(item.title ?? '', async (slug) =>
            Boolean(await model.exists({ slug })),
          ),
        }),
      });
    }
  }
  report(name, isEmpty);
};

const seed = async () => {
  await mongoose.connect(config.databaseUrl);
  await seedProfile();
  await seedSections();
  for (const entry of contentModels) await seedList(entry);
  await mongoose.disconnect();
};

seed().catch((error) => {
  console.error('The content could not be added:', error);
  process.exit(1);
});
