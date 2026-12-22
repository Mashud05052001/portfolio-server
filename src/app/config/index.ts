import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const secret = (name: string) =>
  z
    .string({ error: `${name} is missing` })
    .min(32, `${name} needs at least 32 characters`);

const envSchema = z
  .object({
    NODE_ENV: z.string().default('development'),
    PORT: z.coerce.number().default(5000),
    DATABASE_URL: z
      .string({ error: 'DATABASE_URL is missing' })
      .min(1, 'DATABASE_URL is missing'),

    ADMIN_EMAIL: z
      .email('ADMIN_EMAIL must be an email address')
      .trim()
      .toLowerCase(),
    // bcrypt reads only the first 72 bytes of a password.
    ADMIN_PASSWORD: z
      .string({ error: 'ADMIN_PASSWORD is missing' })
      .min(10, 'ADMIN_PASSWORD needs at least 10 characters')
      .refine(
        (value) => Buffer.byteLength(value) <= 72,
        'ADMIN_PASSWORD is too long',
      ),
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),

    JWT_ACCESS_SECRET: secret('JWT_ACCESS_SECRET'),
    JWT_REFRESH_SECRET: secret('JWT_REFRESH_SECRET'),
    JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
    JWT_REFRESH_EXPIRES_IN: z.string().default('30d'),

    // Websites allowed to use the API from a browser, separated by commas.
    CLIENT_URLS: z.string().default('http://localhost:3000'),

    // Optional: the same text as API_PROXY_SECRET on the website. It lets the
    // website pass on each visitor's own address for the login limit.
    PROXY_SECRET: secret('PROXY_SECRET').or(z.literal('')).optional(),

    // Optional: without these three, everything except image upload works.
    CLOUDINARY_CLOUD_NAME: z.string().optional(),
    CLOUDINARY_API_KEY: z.string().optional(),
    CLOUDINARY_API_SECRET: z.string().optional(),
    CLOUDINARY_FOLDER_NAME: z.string().default("mashud's_portfolio"),
  })
  .refine((env) => env.JWT_ACCESS_SECRET !== env.JWT_REFRESH_SECRET, {
    error: 'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different',
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues.map((issue) => `  - ${issue.message}`);
  console.error(`Fix these settings in the .env file:\n${problems.join('\n')}`);
  process.exit(1);
}

const env = parsed.data;

export default {
  isProduction: env.NODE_ENV === 'production',
  port: env.PORT,
  databaseUrl: env.DATABASE_URL,
  adminEmail: env.ADMIN_EMAIL,
  adminPassword: env.ADMIN_PASSWORD,
  bcryptSaltRounds: env.BCRYPT_SALT_ROUNDS,
  jwtAccessSecret: env.JWT_ACCESS_SECRET,
  jwtRefreshSecret: env.JWT_REFRESH_SECRET,
  jwtAccessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
  jwtRefreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
  clientUrls: env.CLIENT_URLS.split(',').map((url) =>
    url.trim().replace(/\/$/, ''),
  ),
  proxySecret: env.PROXY_SECRET,
  cloudinary: {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
    folder: env.CLOUDINARY_FOLDER_NAME,
  },
};
