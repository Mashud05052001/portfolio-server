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
    ADMIN_PASSWORD_HASH: z
      .string({ error: 'ADMIN_PASSWORD_HASH is missing' })
      .regex(
        /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/,
        'ADMIN_PASSWORD_HASH must be a hash. Make one with: npm run hash-password',
      ),

    JWT_ACCESS_SECRET: secret('JWT_ACCESS_SECRET'),
    JWT_REFRESH_SECRET: secret('JWT_REFRESH_SECRET'),

    // Websites allowed to use the API from a browser, separated by commas.
    CLIENT_URLS: z.string().default('http://localhost:3000'),

    // Optional: the same text as API_PROXY_SECRET on the website. It lets the
    // website pass on each visitor's own address for the login limit.
    PROXY_SECRET: secret('PROXY_SECRET').or(z.literal('')).optional(),

    // The Gmail account that sends the login codes and contact messages. Only
    // optional on your own computer, where the terminal shows the emails.
    CONTACT_EMAIL_USER: z.string().optional(),
    // Google shows it in groups of four, but the spaces are not part of it.
    CONTACT_EMAIL_APP_PASSWORD: z
      .string()
      .transform((value) => value.replace(/\s/g, ''))
      .optional(),

    // Optional: Vercel sends this along when it starts the daily backup.
    CRON_SECRET: secret('CRON_SECRET').or(z.literal('')).optional(),

    // Optional: without these three, image upload and backups don't work.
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
  adminPasswordHash: env.ADMIN_PASSWORD_HASH,
  jwtAccessSecret: env.JWT_ACCESS_SECRET,
  jwtRefreshSecret: env.JWT_REFRESH_SECRET,
  clientUrls: env.CLIENT_URLS.split(',').map((url) =>
    url.trim().replace(/\/$/, ''),
  ),
  proxySecret: env.PROXY_SECRET,
  email: {
    user: env.CONTACT_EMAIL_USER,
    pass: env.CONTACT_EMAIL_APP_PASSWORD,
  },
  cronSecret: env.CRON_SECRET,
  cloudinary: {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
    folder: env.CLOUDINARY_FOLDER_NAME,
  },
};
