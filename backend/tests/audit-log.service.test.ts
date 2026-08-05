import { AuditLogService } from '../src/services/audit-log.service';
import { prisma } from '../src/config/prisma';

// Mock prisma dependency
jest.mock('../src/config/prisma', () => ({
  prisma: {
    auditLog: {
      create: jest.fn(),
      findMany: jest.fn(),
    }
  }
}));

describe('AuditLogService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('should call prisma.auditLog.create with correct data', async () => {
    const logData = {
      userId: 'user-123',
      userName: 'Dr. John',
      patientId: 'patient-456',
      action: 'ACCESS_RECORD',
      endpoint: '/api/medical-records/123',
      ipAddress: '127.0.0.1',
      details: 'Acessou prontuário',
    };

    (prisma.auditLog.create as jest.Mock).mockResolvedValue({ id: 'log-123', ...logData });

    await AuditLogService.log(logData);

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: 'user-123',
        userName: 'Dr. John',
        patientId: 'patient-456',
        action: 'ACCESS_RECORD',
        endpoint: '/api/medical-records/123',
        ipAddress: '127.0.0.1',
        details: 'Acessou prontuário',
        timestamp: expect.any(Date),
      })
    });
  });

  test('should call prisma.auditLog.findMany with default limit and offset', async () => {
    (prisma.auditLog.findMany as jest.Mock).mockResolvedValue([]);

    await AuditLogService.getLogs({});

    expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
      where: {
        userId: undefined,
        patientId: undefined,
        action: undefined,
      },
      orderBy: {
        timestamp: 'desc',
      },
      take: 50,
      skip: 0,
      include: expect.any(Object),
    });
  });

  test('should call prisma.auditLog.findMany with custom limits, offsets, and filters', async () => {
    (prisma.auditLog.findMany as jest.Mock).mockResolvedValue([]);

    await AuditLogService.getLogs({
      userId: 'user-123',
      patientId: 'patient-456',
      action: 'CREATE_RECORD',
      limit: 10,
      offset: 20,
    });

    expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
      where: {
        userId: 'user-123',
        patientId: 'patient-456',
        action: 'CREATE_RECORD',
      },
      orderBy: {
        timestamp: 'desc',
      },
      take: 10,
      skip: 20,
      include: expect.any(Object),
    });
  });
});
