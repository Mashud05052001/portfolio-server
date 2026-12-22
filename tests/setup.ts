import { v2 as cloudinary } from 'cloudinary';

// Set before the app is loaded, so your own .env file is never used here.
Object.assign(process.env, {
  NODE_ENV: 'production',
  DATABASE_URL: 'mongodb://127.0.0.1:27017/portfolio_api_test',
  ADMIN_EMAIL: 'admin@test.com',
  ADMIN_PASSWORD: 'first-password',
  BCRYPT_SALT_ROUNDS: '10',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
  JWT_ACCESS_EXPIRES_IN: '15m',
  JWT_REFRESH_EXPIRES_IN: '30d',
  CLIENT_URLS: 'http://localhost:3000',
  PROXY_SECRET: 'p'.repeat(32),
  CLOUDINARY_CLOUD_NAME: 'test',
  CLOUDINARY_API_KEY: 'test',
  CLOUDINARY_API_SECRET: 'test',
  CLOUDINARY_FOLDER_NAME: 'folder',
});

/** What was sent to the pretend Cloudinary. */
export const images = { uploaded: 0, deleted: [] as string[] };

cloudinary.uploader.upload_stream = ((
  _options: unknown,
  done: (error: undefined, result: { secure_url: string }) => void,
) => ({
  end: () => {
    images.uploaded++;
    done(undefined, {
      secure_url: `https://res.cloudinary.com/test/image/upload/v1/folder/${images.uploaded}.png`,
    });
  },
})) as never;
cloudinary.uploader.destroy = (async (id: string) => {
  images.deleted.push(id);
}) as never;
