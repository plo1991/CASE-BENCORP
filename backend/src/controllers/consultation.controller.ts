import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import {
  ConflictError,
  NotFoundError,
  ForbiddenError,
  UnprocessableEntityError,
  ValidationError,
} from '../domain/errors';
import { AuthenticatedRequest } from '../middlewares/auth';
import { AuditLogService } from '../services/audit-log.service';
import { sseService } from '../services/sse.service';
import { ConsultationStatus, RiskClassification, Role } from '@prisma/client';

const createConsultationSchema = z.object({
  patientId: z.string().uuid('ID do paciente inválido'),
  riskClassification: z.nativeEnum(RiskClassification),
  complaint: z.string().min(5, 'A queixa deve ter no mínimo 5 caracteres'),
  bloodPressure: z.string().optional(),
  temperature: z.coerce.number().optional(),
  heartRate: z.coerce.number().optional(),
  oxygenSaturation: z.coerce.number().optional(),
});

const referConsultationSchema = z.object({
  riskClassification: z.nativeEnum(RiskClassification),
  complaint: z.string().min(5, 'A queixa deve ter no mínimo 5 caracteres'),
  bloodPressure: z.string().optional(),
  temperature: z.coerce.number().optional(),
  heartRate: z.coerce.number().optional(),
  oxygenSaturation: z.coerce.number().optional(),
});

export class ConsultationController {
  static async listQueue(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as AuthenticatedRequest).user;
      const { nameOrCpf, status, period } = req.query;

      const whereClause: any = {};

      // Filter by name or CPF
      if (nameOrCpf) {
        whereClause.patient = {
          OR: [
            { name: { contains: nameOrCpf as string, mode: 'insensitive' } },
            { cpf: { contains: nameOrCpf as string } },
          ],
        };
      }

      // Filter by status
      if (status) {
        whereClause.status = status as ConsultationStatus;
      }

      // Filter by period
      if (period) {
        const now = new Date();
        if (period === 'today') {
          const start = new Date(now.setHours(0, 0, 0, 0));
          whereClause.queueEntryTime = { gte: start };
        } else if (period === 'yesterday') {
          const yesterdayStart = new Date(now.setDate(now.getDate() - 1));
          yesterdayStart.setHours(0, 0, 0, 0);
          const yesterdayEnd = new Date(yesterdayStart);
          yesterdayEnd.setHours(23, 59, 59, 999);
          whereClause.queueEntryTime = { gte: yesterdayStart, lte: yesterdayEnd };
        } else if (period === 'last_week') {
          const lastWeek = new Date(now.setDate(now.getDate() - 7));
          whereClause.queueEntryTime = { gte: lastWeek };
        }
      }

      const consultations = await prisma.consultation.findMany({
        where: whereClause,
        include: {
          patient: {
            select: {
              id: true,
              name: true,
              cpf: true,
              phone: true,
              birthDate: true,
            },
          },
          professional: {
            select: {
              id: true,
              name: true,
              role: true,
            },
          },
        },
        orderBy: [
          {
            status: 'asc',
          },
          {
            queueEntryTime: 'asc',
          },
        ],
      });

      const riskPriority = {
        [RiskClassification.VERMELHO]: 3,
        [RiskClassification.AMARELO]: 2,
        [RiskClassification.VERDE]: 1,
      };

      const sortedConsultations = consultations.sort((a, b) => {
        if (a.status === ConsultationStatus.AGUARDANDO && b.status === ConsultationStatus.AGUARDANDO) {
          const prioA = riskPriority[a.riskClassification] || 0;
          const prioB = riskPriority[b.riskClassification] || 0;
          if (prioA !== prioB) {
            return prioB - prioA; // Higher risk first
          }
        }
        return 0; // Maintain date order
      });

      return res.json(sortedConsultations);
    } catch (error) {
      next(error);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const {
        patientId,
        riskClassification,
        complaint,
        bloodPressure,
        temperature,
        heartRate,
        oxygenSaturation,
      } = createConsultationSchema.parse(req.body);

      // Verify patient exists
      const patient = await prisma.patient.findUnique({ where: { id: patientId } });
      if (!patient) {
        throw new NotFoundError('Paciente não encontrado');
      }

      // Check if patient already has an active or waiting consultation
      const existing = await prisma.consultation.findFirst({
        where: {
          patientId,
          status: { in: [ConsultationStatus.AGUARDANDO, ConsultationStatus.EM_ANDAMENTO] },
        },
      });

      if (existing) {
        throw new ConflictError('Paciente já possui um atendimento ativo ou na fila.');
      }

      const roomName = `room-${patientId.substring(0, 8)}-${crypto.randomBytes(4).toString('hex')}`;

      const consultation = await prisma.consultation.create({
        data: {
          patientId,
          riskClassification,
          complaint,
          bloodPressure,
          temperature,
          heartRate,
          oxygenSaturation,
          roomName,
          status: ConsultationStatus.AGUARDANDO,
        },
        include: { patient: true },
      });

      // Notify SSE clients
      sseService.notify('queue_update', { id: consultation.id, status: consultation.status });

      return res.status(201).json(consultation);
    } catch (error) {
      next(error);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const consultation = await prisma.consultation.findUnique({
        where: { id },
        include: {
          patient: true,
          professional: {
            select: { id: true, name: true, role: true },
          },
          medicalRecord: {
            include: {
              addenda: {
                include: {
                  author: {
                    select: { name: true, role: true },
                  },
                },
                orderBy: { createdAt: 'asc' },
              },
              author: {
                select: { name: true, role: true },
              },
            },
          },
        },
      });

      if (!consultation) {
        throw new NotFoundError('Atendimento não encontrado');
      }

      return res.json(consultation);
    } catch (error) {
      next(error);
    }
  }

  static async start(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const professionalId = (req as AuthenticatedRequest).user?.userId;

      if (!professionalId) {
        throw new ForbiddenError('Profissional não identificado');
      }

      // Rule: Professional with an EM_ANDAMENTO consultation cannot start another.
      const active = await prisma.consultation.findFirst({
        where: {
          professionalId,
          status: ConsultationStatus.EM_ANDAMENTO,
        },
      });

      if (active) {
        throw new ConflictError('Você já possui um atendimento em andamento.');
      }

      // Check current state of consultation
      const consultation = await prisma.consultation.findUnique({ where: { id } });
      if (!consultation) {
        throw new NotFoundError('Atendimento não encontrado');
      }

      // State machine validation: AGUARDANDO -> EM_ANDAMENTO
      if (consultation.status !== ConsultationStatus.AGUARDANDO) {
        throw new UnprocessableEntityError('O atendimento não está aguardando na fila.');
      }

      const patientToken = crypto.randomBytes(32).toString('hex');
      const patientTokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 mins TTL

      // Rule: Only one professional per attendance. Resolve in database using updateMany
      const result = await prisma.consultation.updateMany({
        where: {
          id,
          status: ConsultationStatus.AGUARDANDO,
          professionalId: null,
        },
        data: {
          status: ConsultationStatus.EM_ANDAMENTO,
          professionalId,
          startTime: new Date(),
          patientToken,
          patientTokenExpiresAt,
          patientTokenUsed: false,
        },
      });

      if (result.count === 0) {
        throw new ConflictError('Este atendimento já foi iniciado por outro profissional.');
      }

      // Fetch the updated record
      const updated = await prisma.consultation.findUnique({
        where: { id },
        include: { patient: true },
      });

      // Notify SSE clients
      sseService.notify('queue_update', { id, status: ConsultationStatus.EM_ANDAMENTO });

      return res.json(updated);
    } catch (error) {
      next(error);
    }
  }

  static async referToDoctor(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const professionalId = (req as AuthenticatedRequest).user?.userId;
      const role = (req as AuthenticatedRequest).user?.role;

      if (role !== Role.ENFERMEIRO) {
        throw new ForbiddenError('Apenas enfermeiros podem encaminhar para médicos.');
      }

      const data = referConsultationSchema.parse(req.body);

      const consultation = await prisma.consultation.findUnique({ where: { id } });
      if (!consultation) {
        throw new NotFoundError('Atendimento não encontrado');
      }

      if (consultation.status !== ConsultationStatus.EM_ANDAMENTO) {
        throw new UnprocessableEntityError('O atendimento deve estar em andamento para ser encaminhado.');
      }

      if (consultation.professionalId !== professionalId) {
        throw new ForbiddenError('Você não é o profissional responsável por este atendimento.');
      }

      const updated = await prisma.consultation.update({
        where: { id },
        data: {
          status: ConsultationStatus.AGUARDANDO,
          doctorReferral: true,
          professionalId: null,
          riskClassification: data.riskClassification,
          complaint: data.complaint,
          bloodPressure: data.bloodPressure,
          temperature: data.temperature,
          heartRate: data.heartRate,
          oxygenSaturation: data.oxygenSaturation,
          patientToken: null,
          patientTokenExpiresAt: null,
          patientTokenUsed: false,
        },
      });

      // Notify SSE clients
      sseService.notify('queue_update', { id, status: ConsultationStatus.AGUARDANDO });

      return res.json(updated);
    } catch (error) {
      next(error);
    }
  }

  static async finish(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const professionalId = (req as AuthenticatedRequest).user?.userId;

      const consultation = await prisma.consultation.findUnique({ where: { id } });
      if (!consultation) {
        throw new NotFoundError('Atendimento não encontrado');
      }

      if (consultation.status !== ConsultationStatus.EM_ANDAMENTO) {
        throw new UnprocessableEntityError('Somente atendimentos em andamento podem ser finalizados.');
      }

      if (consultation.professionalId !== professionalId) {
        throw new ForbiddenError('Você não é o profissional responsável por este atendimento.');
      }

      const updated = await prisma.consultation.update({
        where: { id },
        data: {
          status: ConsultationStatus.FINALIZADO,
          endTime: new Date(),
          patientToken: null,
          patientTokenExpiresAt: null,
        },
      });

      // Notify SSE clients
      sseService.notify('queue_update', { id, status: ConsultationStatus.FINALIZADO });

      return res.json(updated);
    } catch (error) {
      next(error);
    }
  }

  static async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;

      const consultation = await prisma.consultation.findUnique({ where: { id } });
      if (!consultation) {
        throw new NotFoundError('Atendimento não encontrado');
      }

      if (consultation.status !== ConsultationStatus.AGUARDANDO) {
        throw new UnprocessableEntityError('Apenas atendimentos aguardando podem ser cancelados.');
      }

      const updated = await prisma.consultation.update({
        where: { id },
        data: {
          status: ConsultationStatus.CANCELADO,
          endTime: new Date(),
        },
      });

      // Notify SSE clients
      sseService.notify('queue_update', { id, status: ConsultationStatus.CANCELADO });

      return res.json(updated);
    } catch (error) {
      next(error);
    }
  }

  static async getRoomToken(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const user = (req as AuthenticatedRequest).user;

      const consultation = await prisma.consultation.findUnique({ where: { id } });
      if (!consultation) {
        throw new NotFoundError('Atendimento não encontrado');
      }

      if (consultation.status !== ConsultationStatus.EM_ANDAMENTO) {
        throw new ForbiddenError('A sala de atendimento não está ativa.');
      }

      if (consultation.professionalId !== user?.userId) {
        throw new ForbiddenError('Você não está designado para este atendimento.');
      }

      return res.json({
        roomName: consultation.roomName,
        participantName: user.name,
        role: user.role,
      });
    } catch (error) {
      next(error);
    }
  }

  static async renewPatientToken(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const professionalId = (req as AuthenticatedRequest).user?.userId;

      const consultation = await prisma.consultation.findUnique({ where: { id } });
      if (!consultation) {
        throw new NotFoundError('Atendimento não encontrado');
      }

      if (consultation.status !== ConsultationStatus.EM_ANDAMENTO) {
        throw new UnprocessableEntityError('Atendimento não está em andamento.');
      }

      if (consultation.professionalId !== professionalId) {
        throw new ForbiddenError('Apenas o profissional responsável pode renovar o link.');
      }

      const patientToken = crypto.randomBytes(32).toString('hex');
      const patientTokenExpiresAt = new Date(Date.now() + 15 * 60 * 1000);

      const updated = await prisma.consultation.update({
        where: { id },
        data: {
          patientToken,
          patientTokenExpiresAt,
          patientTokenUsed: false,
        },
      });

      return res.json({
        patientToken: updated.patientToken,
        expiresAt: updated.patientTokenExpiresAt,
      });
    } catch (error) {
      next(error);
    }
  }

  static async verifyPatientToken(req: Request, res: Response, next: NextFunction) {
    try {
      const { token } = req.query;
      if (!token || typeof token !== 'string') {
        throw new ValidationError('Token é obrigatório');
      }

      const consultation = await prisma.consultation.findFirst({
        where: { patientToken: token },
        include: { patient: true },
      });

      if (!consultation) {
        throw new ForbiddenError('Acesso negado: link inválido ou expirado.');
      }

      if (
        consultation.patientTokenExpiresAt &&
        new Date() > consultation.patientTokenExpiresAt
      ) {
        throw new ForbiddenError('Acesso negado: o link expirou.');
      }

      if (consultation.status !== ConsultationStatus.EM_ANDAMENTO) {
        throw new ForbiddenError('Acesso negado: a sala de atendimento não está ativa.');
      }

      return res.json({
        consultationId: consultation.id,
        roomName: consultation.roomName,
        patientName: consultation.patient.name,
      });
    } catch (error) {
      next(error);
    }
  }
}
