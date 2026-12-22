import { z } from 'zod';
import { optionalText } from '../../crud/fields';

/** The sections the website can show, in their starting order. */
export const defaultSections = [
  { id: 'stats', title: '' },
  { id: 'about-me', title: 'About', menuLabel: 'About' },
  { id: 'research', title: 'Research', menuLabel: 'Research' },
  { id: 'projects', title: 'Projects', menuLabel: 'Projects' },
  { id: 'skills', title: 'Skills', menuLabel: 'Skills' },
  { id: 'experience', title: 'Experience' },
  { id: 'education', title: 'Education', menuLabel: 'Education' },
  { id: 'awards', title: 'Awards' },
  { id: 'leadership', title: 'Leadership' },
  { id: 'languages', title: 'Languages' },
  { id: 'blogs', title: 'Writing' },
  { id: 'contact-me', title: 'Contact', menuLabel: 'Contact' },
].map((section) => ({ menuLabel: '', lead: '', isVisible: true, ...section }));

const sectionSchema = z
  .object({
    id: z.enum(
      defaultSections.map(({ id }) => id),
      'Unknown section',
    ),
    title: optionalText('Title').default(''),
    // Leave this empty to keep the section out of the menu.
    menuLabel: optionalText('Menu label').default(''),
    // The text under the title.
    lead: optionalText('Lead text').default(''),
    isVisible: z.boolean('Choose whether the section is shown'),
  })
  .refine(({ id, title }) => id === 'stats' || title, {
    path: ['title'],
    error: 'Title is required',
  });

export const sectionsSchema = z
  .array(sectionSchema, 'Send the list of sections')
  .refine(
    (sections) =>
      new Set(sections.map(({ id }) => id)).size === sections.length,
    'A section is listed twice',
  );

export type TSection = z.infer<typeof sectionSchema>;
