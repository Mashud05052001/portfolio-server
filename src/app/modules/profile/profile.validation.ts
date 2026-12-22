import { z } from 'zod';
import {
  optionalLink,
  optionalText,
  text,
  textList,
  valueWithLabel,
} from '../../crud/fields';

export const profileSchema = z.object({
  name: text('Name'),
  headline: text('Headline'),
  // "I build" and the phrases that finish it, one after another.
  buildsLead: text('Text before the changing phrases'),
  builds: textList('Phrases').min(1, 'Add at least one phrase'),
  intro: text('Intro'),
  workButton: text('Work button'),
  resumeButton: text('Resume button'),

  stats: z.array(valueWithLabel, 'Numbers must be a list'),

  about: textList('About paragraphs').min(1, 'Add at least one paragraph'),
  highlights: z.array(
    z.object({
      icon: z.enum(['frontend', 'backend', 'research'], 'Choose an icon'),
      title: text('Title'),
      description: text('Description'),
    }),
    'Highlights must be a list',
  ),

  email: z.email('Email must be a valid address'),
  phone: optionalText('Phone'),
  location: optionalText('Location'),
  github: optionalLink('GitHub link'),
  linkedin: optionalLink('LinkedIn link'),
});
