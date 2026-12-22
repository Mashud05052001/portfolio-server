import { model, Schema } from 'mongoose';
import { defaultSections, TSection } from './section.validation';

type TSectionList = { _id: string; sections: TSection[] };

const SECTIONS_ID = 'sections';

// One saved list, so its order is the order on the page.
const SectionList = model<TSectionList>(
  'sections',
  new Schema<TSectionList>({
    _id: { type: String, required: true },
    sections: { type: Schema.Types.Mixed, required: true },
  }),
);

/** The saved sections, followed by any that were not saved yet. */
export const getSections = async (): Promise<TSection[]> => {
  const saved = (await SectionList.findById(SECTIONS_ID))?.sections ?? [];
  const savedIds = new Set(saved.map(({ id }) => id));
  return [...saved, ...defaultSections.filter(({ id }) => !savedIds.has(id))];
};

export const saveSections = (sections: TSection[]) =>
  SectionList.findByIdAndUpdate(SECTIONS_ID, { sections }, { upsert: true });

export const hasSavedSections = () => SectionList.exists({ _id: SECTIONS_ID });
