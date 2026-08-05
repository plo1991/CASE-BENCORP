import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { NotFoundError, ForbiddenError, UnprocessableEntityError } from '../domain/errors';
import { AuthenticatedRequest } from '../middlewares/auth';
import { AuditLogService } from '../services/audit-log.service';
import { Role, ConsultationStatus } from '@prisma/client';

const createRecordSchema = z.object({
  consultationId: z.string().uuid('ID do atendimento inválido'),
  summary: z.string().min(5, 'O resumo clínico deve ter no mínimo 5 caracteres'),
  diagnosis: z.string().min(3, 'O diagnóstico deve ter no mínimo 3 caracteres'),
  prescription: z.string().optional(),
});

const createAddendumSchema = z.object({
  content: z.string().min(5, 'O conteúdo do adendo deve ter no mínimo 5 caracteres'),
});

export class MedicalRecordController {
  static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as AuthenticatedRequest).user;
      if (!user) {
        throw new ForbiddenError('Não autenticado');
      }

      if (user.role === Role.ADMIN) {
        throw new ForbiddenError('Administradores não podem gerenciar prontuários.');
      }

      const { consultationId, summary, diagnosis, prescription } = createRecordSchema.parse(req.body);

      // Verify consultation exists and is active
      const consultation = await prisma.consultation.findUnique({
        where: { id: consultationId },
      });

      if (!consultation) {
        throw new NotFoundError('Atendimento não encontrado');
      }

      if (consultation.status !== ConsultationStatus.EM_ANDAMENTO) {
        throw new UnprocessableEntityError('O prontuário só pode ser registrado durante um atendimento em andamento.');
      }

      if (consultation.professionalId !== user.userId) {
        throw new ForbiddenError('Você não é o profissional responsável por este atendimento.');
      }

      // Check if record already exists for this consultation
      const existingRecord = await prisma.medicalRecord.findUnique({
        where: { consultationId },
      });

      if (existingRecord) {
        throw new UnprocessableEntityError('Já existe um prontuário registrado para este atendimento. Use adendos para correções.');
      }

      // Create record
      const record = await prisma.medicalRecord.create({
        data: {
          consultationId,
          patientId: consultation.patientId,
          authorId: user.userId,
          summary,
          diagnosis,
          prescription,
        },
      });

      // Audit log creation
      await AuditLogService.log({
        userId: user.userId,
        userName: user.name,
        patientId: consultation.patientId,
        action: 'CREATE_RECORD',
        endpoint: '/api/medical-records',
        ipAddress: req.ip,
        details: `Created medical record ${record.id} for consultation ${consultationId}`,
      });

      return res.status(201).json(record);
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const user = (req as AuthenticatedRequest).user;

      if (!user) {
        throw new ForbiddenError('Não autenticado');
      }

      if (user.role === Role.ADMIN) {
        throw new ForbiddenError('Administradores não têm permissão para acessar prontuários.');
      }

      const record = await prisma.medicalRecord.findUnique({
        where: { id },
        include: {
          patient: true,
          author: { select: { name: true, role: true } },
          addenda: {
            include: {
              author: { select: { name: true, role: true } },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (!record) {
        throw new NotFoundError('Prontuário não encontrado');
      }

      // Audit log access
      await AuditLogService.log({
        userId: user.userId,
        userName: user.name,
        patientId: record.patientId,
        action: 'ACCESS_RECORD',
        endpoint: `/api/medical-records/${id}`,
        ipAddress: req.ip,
        details: `Accessed medical record ${record.id} for patient: ${record.patient.name}`,
      });

      return res.json(record);
    } catch (error) {
      next(error);
    }
  }

  static async addAddendum(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const user = (req as AuthenticatedRequest).user;

      if (!user) {
        throw new ForbiddenError('Não autenticado');
      }

      if (user.role === Role.ADMIN) {
        throw new ForbiddenError('Administradores não podem gerenciar adendos.');
      }

      const { content } = createAddendumSchema.parse(req.body);

      const record = await prisma.medicalRecord.findUnique({
        where: { id },
      });

      if (!record) {
        throw new NotFoundError('Prontuário não encontrado');
      }

      // Create addendum
      const addendum = await prisma.medicalRecordAddendum.create({
        data: {
          medicalRecordId: id,
          authorId: user.userId,
          content,
        },
        include: {
          author: { select: { name: true, role: true } },
        },
      });

      // Audit log addendum creation
      await AuditLogService.log({
        userId: user.userId,
        userName: user.name,
        patientId: record.patientId,
        action: 'CREATE_ADDENDUM',
        endpoint: `/api/medical-records/${id}/addenda`,
        ipAddress: req.ip,
        details: `Created addendum ${addendum.id} on medical record ${id}`,
      });

      return res.status(201).json(addendum);
    } catch (error) {
      next(error);
    }
  }
}
