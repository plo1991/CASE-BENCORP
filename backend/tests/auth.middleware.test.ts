import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { authMiddleware, requireRole, AuthenticatedRequest } from '../src/middlewares/auth';
import { env } from '../src/config/env';
import { UnauthorizedError, ForbiddenError } from '../src/domain/errors';
import { Role } from '@prisma/client';

jest.mock('jsonwebtoken');

describe('Auth Middleware', () => {
  let req: Partial<Request>;
  let res: Partial<Response>;
  let next: jest.Mock;

  beforeEach(() => {
    req = {
      headers: {},
    };
    res = {};
    next = jest.fn();
    jest.clearAllMocks();
  });

  test('should throw UnauthorizedError if no authorization header is provided', () => {
    expect(() => {
      authMiddleware(req as Request, res as Response, next);
    }).toThrow(UnauthorizedError);
    expect(next).not.toHaveBeenCalled();
  });

  test('should throw UnauthorizedError if token is malformatted (no Bearer)', () => {
    req.headers!.authorization = 'Token 12345';
    expect(() => {
      authMiddleware(req as Request, res as Response, next);
    }).toThrow(UnauthorizedError);
    expect(next).not.toHaveBeenCalled();
  });

  test('should throw UnauthorizedError if token is empty', () => {
    req.headers!.authorization = 'Bearer ';
    expect(() => {
      authMiddleware(req as Request, res as Response, next);
    }).toThrow(UnauthorizedError);
    expect(next).not.toHaveBeenCalled();
  });

  test('should throw UnauthorizedError if jwt verification fails', () => {
    req.headers!.authorization = 'Bearer valid-token';
    (jwt.verify as jest.Mock).mockImplementation(() => {
      throw new Error('invalid signature');
    });

    expect(() => {
      authMiddleware(req as Request, res as Response, next);
    }).toThrow(UnauthorizedError);
    expect(next).not.toHaveBeenCalled();
  });

  test('should call next and append user payload to req when token is valid', () => {
    req.headers!.authorization = 'Bearer valid-token';
    const payload = { userId: '1', email: 'medico@bencorp.com', role: Role.MEDICO, name: 'Dr. Test' };
    (jwt.verify as jest.Mock).mockReturnValue(payload);

    authMiddleware(req as Request, res as Response, next);

    expect(jwt.verify).toHaveBeenCalledWith('valid-token', env.JWT_SECRET);
    expect((req as AuthenticatedRequest).user).toEqual(payload);
    expect(next).toHaveBeenCalled();
  });
});

describe('Require Role Middleware', () => {
  let req: Partial<AuthenticatedRequest>;
  let res: Partial<Response>;
  let next: jest.Mock;

  beforeEach(() => {
    req = {};
    res = {};
    next = jest.fn();
  });

  test('should throw UnauthorizedError if req.user is undefined', () => {
    const middleware = requireRole([Role.MEDICO]);
    expect(() => {
      middleware(req as Request, res as Response, next);
    }).toThrow(UnauthorizedError);
    expect(next).not.toHaveBeenCalled();
  });

  test('should throw ForbiddenError if user role is not in the allowed roles list', () => {
    req.user = { userId: '1', email: 'enfermeiro@bencorp.com', role: Role.ENFERMEIRO, name: 'Nurse' };
    const middleware = requireRole([Role.MEDICO]);

    expect(() => {
      middleware(req as Request, res as Response, next);
    }).toThrow(ForbiddenError);
    expect(next).not.toHaveBeenCalled();
  });

  test('should call next if user role matches one of the allowed roles', () => {
    req.user = { userId: '1', email: 'medico@bencorp.com', role: Role.MEDICO, name: 'Dr. Test' };
    const middleware = requireRole([Role.MEDICO, Role.ADMIN]);

    middleware(req as Request, res as Response, next);

    expect(next).toHaveBeenCalled();
  });
});
