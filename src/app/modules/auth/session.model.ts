import { model, Schema } from 'mongoose';

const ADMIN_ID = 'admin';

// The login itself is in the settings. The database only keeps a number that
// is part of every token, so raising it ends all sessions.
const Session = model<{ _id: string; version: number }>(
  'adminsessions',
  new Schema({
    _id: { type: String, required: true },
    version: { type: Number, default: 0 },
  }),
);

export const getSessionVersion = async () =>
  (await Session.findById(ADMIN_ID))?.version ?? 0;

export const endAllSessions = () =>
  Session.updateOne(
    { _id: ADMIN_ID },
    { $inc: { version: 1 } },
    { upsert: true },
  );
