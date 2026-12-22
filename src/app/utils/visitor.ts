import { Request } from 'express';
import config from '../config';

/** The website proves itself with the secret that only it and the API know. */
export const isFromWebsite = (req: Request) =>
  Boolean(config.proxySecret) &&
  req.get('x-proxy-secret') === config.proxySecret;

/**
 * The visitor's own address. Requests that come through the website carry it in
 * a header, which is trusted from the website only.
 */
export const getClientIp = (req: Request) =>
  (isFromWebsite(req) && req.get('x-client-ip')) || req.ip || 'unknown';
