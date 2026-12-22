import { z } from 'zod';
import createItemModel, { TContentType } from '../../crud/createItemModel';
import {
  link,
  optionalLink,
  optionalText,
  text,
  textList,
  valueWithLabel,
} from '../../crud/fields';

const activity = z.object({
  title: text('Title'),
  organization: text('Organization'),
  period: text('Period'),
  description: text('Description'),
  // Shown large, such as a rank.
  highlight: optionalText('Highlight'),
});

/**
 * Every kind of content that is a list. The key is its address, so `award` is
 * served at `/api/award`. To add a kind, add an entry here.
 */
export const contentTypes: Record<string, TContentType> = {
  project: {
    name: 'Project',
    collection: 'projects',
    hasImage: true,
    hasPage: true,
    schema: z.object({
      title: text('Title'),
      overview: text('Overview'),
      description: text('Description'),
      tech: textList('Technologies').min(1, 'Add at least one technology'),
      live: link('Live link'),
      githubClient: link('GitHub client link'),
      githubServer: optionalLink('GitHub server link'),
    }),
  },

  blog: {
    name: 'Blog',
    collection: 'blogs',
    hasImage: true,
    hasPage: true,
    schema: z.object({
      title: text('Title'),
      category: text('Category'),
      overview: text('Overview'),
      description: text('Description'),
    }),
  },

  research: {
    name: 'Research',
    collection: 'researches',
    schema: z.object({
      label: text('Label'),
      title: text('Title'),
      venue: optionalText('Venue'),
      status: optionalText('Status'),
      period: text('Period'),
      points: textList('Points'),
      metrics: z.array(valueWithLabel, 'Results must be a list'),
      tech: textList('Technologies'),
      // The model diagram: two inputs that are encoded, compared and judged.
      // Send null to remove it.
      pipeline: z
        .object({
          streams: z
            .array(
              z.object({
                signal: z.enum(['visual', 'audio'], 'Choose visual or audio'),
                input: text('Input'),
                encoder: text('Encoder'),
              }),
            )
            .length(2, 'The diagram needs exactly two inputs'),
          encoderNote: text('Encoder note'),
          fusion: text('Comparison step'),
          fusionNote: text('Comparison note'),
          output: text('Output'),
          outputNote: text('Output note'),
        })
        .nullable()
        .optional(),
    }),
  },

  'skill-group': {
    name: 'Skill group',
    collection: 'skillgroups',
    schema: z.object({
      title: text('Title'),
      skills: z.array(
        z.object({
          name: text('Skill name'),
          // An icon that comes with the website, or an uploaded one.
          image: z
            .string()
            .regex(/^\/icons\/[\w-]+\.svg$/, 'Choose an icon from the list')
            .or(optionalLink('Icon')),
        }),
        'Skills must be a list',
      ),
    }),
  },

  education: {
    name: 'Education',
    collection: 'educations',
    schema: z.object({
      course: text('Course'),
      institution: text('Institution'),
      period: text('Period'),
      result: optionalText('Result'),
      details: optionalText('Details'),
    }),
  },

  experience: {
    name: 'Experience',
    collection: 'experiencies',
    schema: z.object({
      designation: text('Designation'),
      company: text('Company'),
      period: text('Period'),
      location: optionalText('Location'),
      description: optionalText('Description'),
      technologies: textList('Technologies').optional(),
    }),
  },

  award: { name: 'Award', collection: 'awards', schema: activity },

  leadership: {
    name: 'Leadership',
    collection: 'leaderships',
    schema: activity,
  },

  language: {
    name: 'Language',
    collection: 'languages',
    schema: z.object({
      name: text('Name'),
      level: text('Level'),
    }),
  },
};

/** The address and database model of every kind. */
export const contentModels = Object.entries(contentTypes).map(
  ([path, type]) => [path, createItemModel(type)] as const,
);
