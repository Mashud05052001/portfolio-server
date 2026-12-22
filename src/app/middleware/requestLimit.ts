import httpStatus from 'http-status';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { getClientIp, isFromWebsite } from '../utils/visitor';

/**
 * Stops one address from flooding the API. It counts in memory, because a
 * database write for each request would cost more than the request itself.
 */
const requestLimit = rateLimit({
  windowMs: 60 * 1000,
  limit: 200,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => ipKeyGenerator(getClientIp(req)),
  // The website itself, when it loads the content for its pages.
  skip: (req) => isFromWebsite(req) && !req.get('x-client-ip'),
  handler: (_req, res) => {
    res.status(httpStatus.TOO_MANY_REQUESTS).json({
      success: false,
      message: 'Too many requests. Try again in a minute.',
    });
  },
});

export default requestLimit;
