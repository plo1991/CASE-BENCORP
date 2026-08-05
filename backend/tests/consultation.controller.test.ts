import { ConsultationController } from '../src/controllers/consultation.controller';
import { Request, Response } from 'express';
import { prisma } from '../src/config/prisma';
import { ConflictError, NotFoundError, UnprocessableEntityError } from '../src/domain/errors';
import { ConsultationStatus, Role } from '@prisma/client';

// Mock the prisma dependency
jest.mock('../src/config/prisma', () => ({
  prisma: {
    consultation: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    patient: {
      findUnique: jest.fn(),
    }
  }
}));

// Mock sseService
jest.mock('../src/services/sse.service', () => ({
  sseService: {
    notify: jest.fn(),
  }
}));

describe('ConsultationController.start', () => {
  let req: Partial<Request>;
  let res: Partial<Response>;
  let next: jest.Mock;

  beforeEach(() => {
    req = {
      params: { id: 'consultation-id-123' },
    };
    res = {
      json: jest.fn(),
    };
    next = jest.fn();
    (req as any).user = { userId: 'doctor-id-123', role: Role.MEDICO, name: 'Dr. John' };
    jest.clearAllMocks();
  });

  test('should throw ConflictError if the professional already has an active consultation', async () => {
    (prisma.consultation.findFirst as jest.Mock).mockResolvedValue({
      id: 'another-consultation',
      status: ConsultationStatus.EM_ANDAMENTO,
    });

    await ConsultationController.start(req as Request, res as Response, next);

    expect(prisma.consultation.findFirst).toHaveBeenCalledWith({
      where: {
        professionalId: 'doctor-id-123',
        status: ConsultationStatus.EM_ANDAMENTO,
      }
    });
    expect(next).toHaveBeenCalledWith(expect.any(ConflictError));
  });

  test('should throw NotFoundError if consultation does not exist', async () => {
    (prisma.consultation.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.consultation.findUnique as jest.Mock).mockResolvedValue(null);

    await ConsultationController.start(req as Request, res as Response, next);

    expect(next).toHaveBeenCalledWith(expect.any(NotFoundError));
  });

  test('should throw UnprocessableEntityError if consultation status is not AGUARDANDO', async () => {
    (prisma.consultation.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.consultation.findUnique as jest.Mock).mockResolvedValue({
      id: 'consultation-id-123',
      status: ConsultationStatus.FINALIZADO,
    });

    await ConsultationController.start(req as Request, res as Response, next);

    expect(next).toHaveBeenCalledWith(expect.any(UnprocessableEntityError));
  });

  test('should throw ConflictError if updateMany returns count 0 (race condition lost)', async () => {
    (prisma.consultation.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.consultation.findUnique as jest.Mock).mockResolvedValue({
      id: 'consultation-id-123',
      status: ConsultationStatus.AGUARDANDO,
    });
    (prisma.consultation.updateMany as jest.Mock).mockResolvedValue({ count: 0 });

    await ConsultationController.start(req as Request, res as Response, next);

    expect(prisma.consultation.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'consultation-id-123',
        status: ConsultationStatus.AGUARDANDO,
        professionalId: null,
      },
      data: expect.any(Object),
    });
    expect(next).toHaveBeenCalledWith(expect.any(ConflictError));
  });

  test('should successfully start consultation if race condition won', async () => {
    (prisma.consultation.findFirst as jest.Mock).mockResolvedValue(null);
    (prisma.consultation.findUnique as jest.Mock)
      .mockResolvedValueOnce({
        id: 'consultation-id-123',
        status: ConsultationStatus.AGUARDANDO,
      }) // First call to check state
      .mockResolvedValueOnce({
        id: 'consultation-id-123',
        status: ConsultationStatus.EM_ANDAMENTO,
        professionalId: 'doctor-id-123',
        patient: { name: 'Patient Test' },
      }); // Second call to fetch updated

    (prisma.consultation.updateMany as jest.Mock).mockResolvedValue({ count: 1 });

    await ConsultationController.start(req as Request, res as Response, next);

    expect(res.json).toHaveBeenCalledWith({
      id: 'consultation-id-123',
      status: ConsultationStatus.EM_ANDAMENTO,
      professionalId: 'doctor-id-123',
      patient: { name: 'Patient Test' },
    });
    expect(next).not.toHaveBeenCalled();
  });
});
