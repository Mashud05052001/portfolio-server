import { Request, Response } from 'express';
import app from './app';
import { prepare } from './app/utils/prepare';

let ready: Promise<void> | undefined;

/** Vercel calls this for each request. The connection is kept between them. */
export default async function handler(req: Request, res: Response) {
  try {
    ready ??= prepare();
    await ready;
  } catch (error) {
    // Forget the failed attempt, so the next request tries again.
    ready = undefined;
    console.error('The API could not start:', error);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(
      JSON.stringify({ success: false, message: 'The API is not available' }),
    );
    return;
  }

  app(req, res);
}
