import { prisma } from '../config/prisma';

export class AuditLogService {
  static async log({
    userId,
    userName,
    patientId,
    action,
    endpoint,
    ipAddress,
    details,
  }: {
    userId?: string;
    userName?: string;
    patientId?: string;
    action: string;
    endpoint: string;
    ipAddress?: string;
    details?: string;
  }) {
    try {
      return await prisma.auditLog.create({
        data: {
          userId,
          userName,
          patientId,
          action,
          endpoint,
          ipAddress,
          details,
          timestamp: new Date(),
        },
      });
    } catch (error) {
      console.error('Failed to create audit log:', error);
    }
  }

  static async getLogs(filters: {
    userId?: string;
    patientId?: string;
    action?: string;
    limit?: number;
    offset?: number;
  }) {
    return prisma.auditLog.findMany({
      where: {
        userId: filters.userId,
        patientId: filters.patientId,
        action: filters.action,
      },
      orderBy: {
        timestamp: 'desc',
      },
      take: filters.limit || 50,
      skip: filters.offset || 0,
      include: {
        user: {
          select: {
            name: true,
            email: true,
            role: true,
          },
        },
      },
    });
  }
}
