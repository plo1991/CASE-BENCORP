import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { NotFoundError, ForbiddenError } from '../domain/errors';
import { AuthenticatedRequest } from '../middlewares/auth';
import { AuditLogService } from '../services/audit-log.service';
import { Role } from '@prisma/client';

const createPatientSchema = z.object({
  name: z.string().min(2, 'Nome deve ter no mínimo 2 caracteres'),
  cpf: z.string().regex(/^\d{3}\.\d{3}\.\d{3}-\d{2}$/, 'CPF deve estar no formato 000.000.000-00'),
  phone: z.string().min(8, 'Telefone inválido'),
  email: z.string().email('E-mail inválido'),
  birthDate: z.string().transform((val) => new Date(val)),
});

export class PatientController {
  static async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { search } = req.query;

      const whereClause: any = {};
      if (search) {
        whereClause.OR = [
          { name: { contains: search as string, mode: 'insensitive' } },
          { cpf: { contains: search as string } },
        ];
      }

      const patients = await prisma.patient.findMany({
        where: whereClause,
        orderBy: { name: 'asc' },
      });

      return res.json(patients);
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

      // Check if ADMIN is accessing clinical record
      if (user.role === Role.ADMIN) {
        // ADMIN can access basic patient details but NOT medical history/records.
        const patient = await prisma.patient.findUnique({
          where: { id },
        });

        if (!patient) {
          throw new NotFoundError('Paciente não encontrado');
        }

        return res.json({
          ...patient,
          consultations: [], // Clinical history blocked for Admin
        });
      }

      // Nurses and Doctors can access full clinical history
      const patient = await prisma.patient.findUnique({
        where: { id },
        include: {
          consultations: {
            include: {
              professional: {
                select: { name: true, role: true },
              },
              medicalRecord: {
                include: {
                  author: {
                    select: { name: true, role: true },
                  },
                },
              },
            },
            orderBy: { queueEntryTime: 'desc' },
          },
        },
      });

      if (!patient) {
        throw new NotFoundError('Paciente não encontrado');
      }

      // Log access to medical record
      await AuditLogService.log({
        userId: user.userId,
        userName: user.name,
        patientId: patient.id,
        action: 'ACCESS_PATIENT_HISTORY',
        endpoint: `/api/patients/${id}`,
        ipAddress: req.ip,
        details: `Accessed full patient clinical history and medical records for patient: ${patient.name}`,
      });

      return res.json(patient);
    } catch (error) {
      next(error);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const data = createPatientSchema.parse(req.body);

      const existing = await prisma.patient.findUnique({
        where: { cpf: data.cpf },
      });

      if (existing) {
        throw new ForbiddenError('Já existe um paciente cadastrado com este CPF.');
      }

      const patient = await prisma.patient.create({
        data,
      });

      return res.status(201).json(patient);
    } catch (error) {
      next(error);
    }
  }
}
