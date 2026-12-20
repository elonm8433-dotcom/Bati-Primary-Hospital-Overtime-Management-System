import AppError from '../utils/AppError.js';

export function notFound(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404));
}

export function errorHandler(error, req, res, next) {
  let err = error;
  if (err?.name === 'ValidationError') err = new AppError(Object.values(err.errors).map((x) => x.message).join('; '), 422);
  if (err?.code === 11000) err = new AppError('A record with the same unique value already exists.', 409);
  if (err?.name === 'CastError') err = new AppError('The requested record does not exist.', 404);
  const status = err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    success: false,
    message: status >= 500 && process.env.NODE_ENV === 'production' ? 'An unexpected server error occurred.' : err.message,
    ...(err.details ? { details: err.details } : {})
  });
}
