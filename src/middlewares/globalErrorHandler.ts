import { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import multer from 'multer';

const globalErrorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  const isProd = process.env.NODE_ENV === 'production';

  let statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 500;
  let message = statusCode < 500 && err?.message ? err.message : 'Something went wrong!';
  let errorDetails: unknown = isProd ? null : err?.message || null;

  if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation Error';
    errorDetails = {
      issues: err.issues.map((issue) => ({
        field: issue.path[issue.path.length - 1],
        message: issue.message,
      })),
    };
  } else if (err instanceof multer.MulterError) {
    statusCode = 400;
    message = err.code === 'LIMIT_FILE_SIZE' ? 'File size exceeds 5MB limit' : err.message;
    errorDetails = null;
  } else if (err?.name === 'PrismaClientKnownRequestError') {
    if (err.code === 'P2002') {
      statusCode = 409;
      message = 'Duplicate entry error';
      errorDetails = isProd ? null : err.meta;
    } else if (err.code === 'P2025') {
      statusCode = 404;
      message = 'Requested record not found';
      errorDetails = null;
    }
  } else if (err?.name === 'PrismaClientValidationError') {
    statusCode = 400;
    message = 'Invalid database query payload';
    errorDetails = isProd ? null : err.message;
  }

  res.status(statusCode).json({
    success: false,
    message,
    errorDetails,
  });
};

export default globalErrorHandler;
