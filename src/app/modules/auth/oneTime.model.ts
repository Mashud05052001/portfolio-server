import { randomBytes, randomInt } from 'node:crypto';
import { model, Schema } from 'mongoose';
import { toHash } from './admin.model';

export const CODE_SECONDS = 60;
export const RESET_MINUTES = 15;
const CODE_TRIES = 3;

const expiresAt = { type: Date, required: true, expires: 0 };
const createSecret = () => randomBytes(32).toString('base64url');

/** A login that waits for the code from the email. */
type TLoginCode = {
  _id: string;
  codeHash: string;
  /** Ending all sessions also ends the logins that are still waiting. */
  version: number;
  tries: number;
  expiresAt: Date;
};
const LoginCode = model<TLoginCode>(
  'logincodes',
  new Schema<TLoginCode>({
    _id: { type: String, required: true },
    codeHash: { type: String, required: true },
    version: { type: Number, required: true },
    tries: { type: Number, default: 0 },
    expiresAt,
  }),
);

export const createCode = () => String(randomInt(1_000_000)).padStart(6, '0');

/**
 * Returns the id that the browser keeps. The code only works together with it,
 * so it is of no use in any other browser.
 */
export const saveCode = async (code: string, version: number) => {
  const id = createSecret();
  await LoginCode.create({
    _id: toHash(id),
    codeHash: toHash(id + code),
    version,
    expiresAt: new Date(Date.now() + CODE_SECONDS * 1000),
  });
  return id;
};

/** A right code works only once. */
export const useCode = async (
  id: string,
  code: string,
  version: number,
): Promise<'right' | 'wrong' | 'expired'> => {
  // Counted in one database step, so many tries at the same time don't help.
  const waiting = await LoginCode.findOneAndUpdate(
    {
      _id: toHash(id),
      version,
      tries: { $lt: CODE_TRIES },
      expiresAt: { $gt: new Date() },
    },
    { $inc: { tries: 1 } },
    { returnDocument: 'after' },
  );
  if (!waiting) return 'expired';
  if (waiting.codeHash !== toHash(id + code)) {
    return waiting.tries < CODE_TRIES ? 'wrong' : 'expired';
  }

  const { deletedCount } = await LoginCode.deleteOne({ _id: waiting._id });
  return deletedCount === 1 ? 'right' : 'expired';
};

/** A link from a "Forgot password" email. Only its hash is saved. */
const PasswordReset = model<{ _id: string; expiresAt: Date }>(
  'passwordresets',
  new Schema({ _id: { type: String, required: true }, expiresAt }),
);

export const createReset = async () => {
  const token = createSecret();
  await PasswordReset.create({
    _id: toHash(token),
    expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000),
  });
  return token;
};

/** Says whether the link was valid, and makes every link useless after that. */
export const useReset = async (token: string) => {
  const reset = await PasswordReset.findOneAndDelete({
    _id: toHash(token),
    expiresAt: { $gt: new Date() },
  });
  if (reset) await PasswordReset.deleteMany();
  return Boolean(reset);
};
