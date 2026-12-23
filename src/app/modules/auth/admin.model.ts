import { createHash } from 'node:crypto';
import { model, Schema } from 'mongoose';
import config from '../../config';

const ADMIN_ID = 'admin';

type TAdmin = {
  _id: string;
  /** Part of every token, so raising it ends all sessions. */
  version: number;
  /** Set when the password was changed with "Forgot password". */
  passwordHash?: string;
  /** The password in the settings that `passwordHash` took the place of. */
  replaces?: string;
};

const Admin = model<TAdmin>(
  'adminsessions',
  new Schema<TAdmin>({
    _id: { type: String, required: true },
    version: { type: Number, default: 0 },
    passwordHash: String,
    replaces: String,
  }),
);

export const toHash = (text: string) =>
  createHash('sha256').update(text).digest('hex');

export const getAdmin = async () => {
  const saved = await Admin.findById(ADMIN_ID);
  // A new ADMIN_PASSWORD_HASH in the settings always wins, so the owner of the
  // server can get in even without the email account.
  const isReplaced = saved?.replaces === toHash(config.adminPasswordHash);

  return {
    version: saved?.version ?? 0,
    passwordHash:
      (isReplaced && saved?.passwordHash) || config.adminPasswordHash,
  };
};

export const endAllSessions = () =>
  Admin.updateOne(
    { _id: ADMIN_ID },
    { $inc: { version: 1 } },
    { upsert: true },
  );

/** Saves a new password and ends all sessions. */
export const changePassword = (passwordHash: string) =>
  Admin.updateOne(
    { _id: ADMIN_ID },
    {
      $set: { passwordHash, replaces: toHash(config.adminPasswordHash) },
      $inc: { version: 1 },
    },
    { upsert: true },
  );

/** Says whether a token is the admin's and its session was not ended. */
export const isActiveSession = async (token: {
  email: string;
  version: number;
}) =>
  token.email === config.adminEmail &&
  token.version === (await getAdmin()).version;
