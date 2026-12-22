import { RequestHandler } from 'express';

/** Passes errors from an async handler to the global error handler. */
const catchAsync = (handler: RequestHandler): RequestHandler => {
  return (req, res, next) => {
    Promise.resolve()
      .then(() => handler(req, res, next))
      .catch(next);
  };
};

export default catchAsync;
