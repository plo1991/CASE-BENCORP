import { Request, Response, NextFunction } from 'express';
import { AppError } from '../domain/errors';

export function errorHandler(
  error: Error,
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      status: 'error',
      message: error.message,
    });
  }

  // Handle Prisma specific unique constraint/foreign key error codes if not caught in service
  // For example Prisma error P2002 is unique constraint violation
  if (error.message.includes('Unique constraint failed')) {
    return res.status(409).json({
      status: 'error',
      message: 'A resource with these details already exists.',
    });
  }

  console.error('💥 Unexpected Server Error:', error);

  return res.status(500).json({
    status: 'error',
    message: 'Internal server error',
  });
}
