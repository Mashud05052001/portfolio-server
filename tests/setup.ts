import bcrypt from 'bcrypt';
import { v2 as cloudinary } from 'cloudinary';
import nodemailer from 'nodemailer';

// Set before the app is loaded, so your own .env file is never used here.
Object.assign(process.env, {
  NODE_ENV: 'production',
  DATABASE_URL: 'mongodb://127.0.0.1:27017/portfolio_api_test',
  ADMIN_EMAIL: 'admin@test.com',
  ADMIN_PASSWORD_HASH: bcrypt.hashSync('first-password', 10),
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  CLIENT_URLS: 'http://localhost:3000',
  PROXY_SECRET: 'p'.repeat(32),
  CRON_SECRET: 'c'.repeat(32),
  CONTACT_EMAIL_USER: 'sender@test.com',
  CONTACT_EMAIL_APP_PASSWORD: 'abcd efgh ijkl mnop',
  CLOUDINARY_CLOUD_NAME: 'test',
  CLOUDINARY_API_KEY: 'test',
  CLOUDINARY_API_SECRET: 'test',
  CLOUDINARY_FOLDER_NAME: 'folder',
});

/** What was sent to the pretend Cloudinary. */
export const images = { uploaded: 0, deleted: [] as string[] };
/** The pretend storage of the backups, by name. */
export const backups = new Map<string, Buffer>();
/** Every email that would have been sent. */
export const emails: { to: string; subject: string; text: string }[] = [];
export const mail = { isBroken: false };

nodemailer.createTransport = (() => ({
  sendMail: async (email: (typeof emails)[number]) => {
    if (mail.isBroken) throw new Error('No connection');
    emails.push(email);
  },
})) as never;

cloudinary.uploader.upload_stream = ((
  options: { resource_type: string; public_id: string },
  done: (error: undefined, result: { secure_url: string }) => void,
) => ({
  end: (data: Buffer) => {
    if (options.resource_type === 'raw') {
      backups.set(options.public_id, data);
      return done(undefined, { secure_url: '' });
    }
    images.uploaded++;
    done(undefined, {
      secure_url: `https://res.cloudinary.com/test/image/upload/v1/folder/${images.uploaded}.png`,
    });
  },
})) as never;
cloudinary.uploader.destroy = (async (id: string) => {
  images.deleted.push(id);
}) as never;

cloudinary.api.resources = (async ({ prefix }: { prefix: string }) => ({
  resources: [...backups]
    .filter(([id]) => id.startsWith(prefix))
    .map(([public_id, data]) => ({
      public_id,
      created_at: '2026-12-23T20:00:00Z',
      bytes: data.length,
    })),
})) as never;
cloudinary.api.delete_resources = (async (ids: string[]) => {
  ids.forEach((id) => backups.delete(id));
}) as never;
cloudinary.api.resources_by_tag = (async () => ({
  resources: Array.from({ length: images.uploaded }, (_, index) => ({
    public_id: `folder/${index + 1}`,
  })).filter(({ public_id }) => !images.deleted.includes(public_id)),
})) as never;
cloudinary.utils.private_download_url = ((id: string) =>
  `data:text/plain;base64,${backups.get(id)?.toString('base64')}`) as never;
