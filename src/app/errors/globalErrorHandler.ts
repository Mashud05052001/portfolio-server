import { ErrorRequestHandler } from 'express';
import httpStatus from 'http-status';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import multer from 'multer';
import { ZodError } from 'zod';
import AppError from './AppError';

type TErrorSource = { path: string; message: string };
type TErrorDetails = {
  statusCode: number;
  message: string;
  errorSources?: TErrorSource[];
};

const describeError = (error: unknown): TErrorDetails => {
  if (error instanceof AppError) {
    return { statusCode: error.statusCode, message: error.message };
  }
  if (error instanceof ZodError) {
    return {
      statusCode: httpStatus.BAD_REQUEST,
      message: 'Validation Error',
      errorSources: error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    };
  }
  if (error instanceof mongoose.Error.ValidationError) {
    return {
      statusCode: httpStatus.BAD_REQUEST,
      message: 'Validation Error',
      errorSources: Object.values(error.errors).map(({ path, message }) => ({
        path,
        message,
      })),
    };
  }
  if (error instanceof mongoose.Error.CastError) {
    return { statusCode: httpStatus.BAD_REQUEST, message: 'Invalid ID' };
  }
  // Also covers expired tokens.
  if (error instanceof jwt.JsonWebTokenError) {
    return {
      statusCode: httpStatus.UNAUTHORIZED,
      message: 'Your session has ended. Please log in again.',
    };
  }
  if (error instanceof multer.MulterError) {
    return error.code === 'LIMIT_FILE_SIZE'
      ? {
          statusCode: httpStatus.REQUEST_ENTITY_TOO_LARGE,
          message: 'The file must be smaller than 3 MB',
        }
      : { statusCode: httpStatus.BAD_REQUEST, message: error.message };
  }
  // Express marks problems in the request itself, such as broken JSON.
  if (error instanceof Error && 'status' in error) {
    const status = Number(error.status);
    if (status >= 400 && status < 500) {
      return { statusCode: status, message: 'The request could not be read' };
    }
  }

  // Unexpected: keep the details in the server log only.
  console.error(error);
  return {
    statusCode: httpStatus.INTERNAL_SERVER_ERROR,
    message: 'Something went wrong!',
  };
};

// Express recognises an error handler by its four parameters.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const globalErrorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  const { statusCode, message, errorSources } = describeError(error);

  res.status(statusCode).json({
    success: false,
    message,
    errorSources: errorSources ?? [{ path: '', message }],
  });
};

export default globalErrorHandler;
