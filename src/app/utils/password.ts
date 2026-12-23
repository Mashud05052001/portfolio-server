import bcrypt from 'bcrypt';
import { z } from 'zod';

const SALT_ROUNDS = 12;
const MIN_LENGTH = 12;
// bcrypt reads only the first 72 bytes of a password.
const MAX_BYTES = 72;

export const newPasswordSchema = z
  .string('Password is required')
  .refine(
    (password) =>
      password.length >= MIN_LENGTH && Buffer.byteLength(password) <= MAX_BYTES,
    `Use a password of ${MIN_LENGTH} to ${MAX_BYTES} characters`,
  );

export const hashPassword = (password: string) =>
  bcrypt.hash(password, SALT_ROUNDS);
