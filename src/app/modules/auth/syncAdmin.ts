import bcrypt from 'bcrypt';
import config from '../../config';
import { User } from './user.model';

/**
 * Makes the admin account match ADMIN_EMAIL and ADMIN_PASSWORD, so changing
 * them in the .env file and restarting is enough. Older accounts are removed.
 */
export const syncAdmin = async () => {
  const admin = await User.findOne({ role: 'Admin' })
    .sort('createdAt')
    .select('+password');

  const isUpToDate =
    admin?.email === config.adminEmail &&
    (await bcrypt.compare(config.adminPassword, admin.password));

  if (!isUpToDate) {
    const password = await bcrypt.hash(
      config.adminPassword,
      config.bcryptSaltRounds,
    );
    await User.findOneAndUpdate(
      { role: 'Admin' },
      {
        $set: { email: config.adminEmail, password },
        $inc: { sessionVersion: 1 },
      },
      { sort: { createdAt: 1 }, upsert: true },
    );
    console.log('The admin account now matches the .env file.');
  }

  const current = await User.findOne({ role: 'Admin' }).sort('createdAt');
  if (current) await User.deleteMany({ _id: { $ne: current._id } });
};
