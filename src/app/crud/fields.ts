import { z } from 'zod';

// Small building blocks for the validation schemas.

export const text = (label: string) =>
  z.string(`${label} is required`).trim().min(1, `${label} is required`);

/** May be left out, or sent empty to clear it. */
export const optionalText = (label: string) =>
  z.string(`${label} must be text`).trim().optional();

export const textList = (label: string) =>
  z.array(text(label), `${label} must be a list`);

export const link = (label: string) =>
  z.url({
    protocol: /^https?$/,
    error: `${label} must be a full link, starting with https://`,
  });

export const optionalLink = (label: string) =>
  z.literal('').or(link(label)).optional();

/** A large value with a line under it, such as "99.62%" and "Accuracy". */
export const valueWithLabel = z.object({
  value: text('Value'),
  label: text('Label'),
});
