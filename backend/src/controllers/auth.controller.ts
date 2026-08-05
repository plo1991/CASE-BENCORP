import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { UnauthorizedError, ConflictError, NotFoundError, ForbiddenError } from '../domain/errors';
import { AuthenticatedRequest } from '../middlewares/auth';
import { Role } from '@prisma/client';

const loginSchema = z.object({
  email: z.string().email('E-mail inválido'),
  password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres'),
});

const createUserSchema = z.object({
  email: z.string().email('E-mail inválido'),
  password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres'),
  name: z.string().min(2, 'Nome deve ter no mínimo 2 caracteres'),
  role: z.nativeEnum(Role, { errorMap: () => ({ message: 'Cargo inválido' }) }),
});

const updateUserRoleSchema = z.object({
  role: z.nativeEnum(Role),
});

export class AuthController {
  static async login(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = loginSchema.parse(req.body);

      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        throw new UnauthorizedError('Credenciais inválidas');
      }

      const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
      if (!isPasswordValid) {
        throw new UnauthorizedError('Credenciais inválidas');
      }

      const token = jwt.sign(
        {
          userId: user.id,
          email: user.email,
          role: user.role,
          name: user.name,
        },
        env.JWT_SECRET,
        { expiresIn: env.JWT_EXPIRATION as any }
      );

      return res.json({
        token,
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  static async me(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as AuthenticatedRequest).user?.userId;
      if (!userId) {
        throw new UnauthorizedError('Não autenticado');
      }

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true, role: true },
      });

      if (!user) {
        throw new NotFoundError('Usuário não encontrado');
      }

      return res.json(user);
    } catch (error) {
      next(error);
    }
  }

  // Admin Actions
  static async listUsers(req: Request, res: Response, next: NextFunction) {
    try {
      const users = await prisma.user.findMany({
        select: { id: true, email: true, name: true, role: true, createdAt: true },
        orderBy: { name: 'asc' },
      });
      return res.json(users);
    } catch (error) {
      next(error);
    }
  }

  static async createUser(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password, name, role } = createUserSchema.parse(req.body);

      const existingUser = await prisma.user.findUnique({ where: { email } });
      if (existingUser) {
        throw new ConflictError('E-mail já está em uso');
      }

      const passwordHash = await bcrypt.hash(password, 10);

      const user = await prisma.user.create({
        data: { email, passwordHash, name, role },
        select: { id: true, email: true, name: true, role: true, createdAt: true },
      });

      return res.status(201).json(user);
    } catch (error) {
      next(error);
    }
  }

  static async updateUserRole(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { role } = updateUserRoleSchema.parse(req.body);

      const user = await prisma.user.findUnique({ where: { id } });
      if (!user) {
        throw new NotFoundError('Usuário não encontrado');
      }

      if (user.id === (req as AuthenticatedRequest).user?.userId) {
        throw new ForbiddenError('Não é possível alterar seu próprio cargo');
      }

      const updated = await prisma.user.update({
        where: { id },
        data: { role },
        select: { id: true, email: true, name: true, role: true },
      });

      return res.json(updated);
    } catch (error) {
      next(error);
    }
  }

  static async deleteUser(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const user = await prisma.user.findUnique({ where: { id } });
      if (!user) {
        throw new NotFoundError('Usuário não encontrado');
      }

      if (user.id === (req as AuthenticatedRequest).user?.userId) {
        throw new ForbiddenError('Não é possível excluir seu próprio usuário');
      }

      await prisma.user.delete({ where: { id } });

      return res.json({ message: 'Usuário excluído com sucesso' });
    } catch (error) {
      next(error);
    }
  }
}
