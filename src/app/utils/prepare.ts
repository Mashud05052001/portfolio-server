import mongoose from 'mongoose';
import config from '../config';
import { syncAdmin } from '../modules/auth/syncAdmin';

/** Everything that must be ready before the first request. */
export const prepare = async () => {
  await mongoose.connect(config.databaseUrl);
  await syncAdmin();
};
