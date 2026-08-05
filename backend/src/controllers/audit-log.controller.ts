import { Request, Response, NextFunction } from 'express';
import { AuditLogService } from '../services/audit-log.service';

export class AuditLogController {
  static async list(req: Request, res: Response, next: NextFunction) {
    try {
      const { userId, patientId, action, limit, offset } = req.query;

      const logs = await AuditLogService.getLogs({
        userId: userId as string,
        patientId: patientId as string,
        action: action as string,
        limit: limit ? parseInt(limit as string, 10) : 50,
        offset: offset ? parseInt(offset as string, 10) : 0,
      });

      return res.json(logs);
    } catch (error) {
      next(error);
    }
  }
}
