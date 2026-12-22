/** "Plant Pals!" → "plant-pals" */
const toSlug = (title: string) =>
  title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Turns a title into a web address that no other item uses. */
export const createSlug = async (
  title: string,
  isTaken: (slug: string) => Promise<boolean>,
) => {
  const base = toSlug(title) || 'item';
  let slug = base;
  for (let number = 2; await isTaken(slug); number++) {
    slug = `${base}-${number}`;
  }
  return slug;
};
