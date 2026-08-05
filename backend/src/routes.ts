import { Router } from 'express';
import { AuthController } from './controllers/auth.controller';
import { ConsultationController } from './controllers/consultation.controller';
import { PatientController } from './controllers/patient.controller';
import { MedicalRecordController } from './controllers/medical-record.controller';
import { AuditLogController } from './controllers/audit-log.controller';
import { authMiddleware, requireRole } from './middlewares/auth';
import { Role } from '@prisma/client';

const router = Router();

// --- Auth Routes ---
router.post('/auth/login', AuthController.login);
router.get('/auth/me', authMiddleware, AuthController.me);

// --- User Management (Admin Only) ---
router.get('/users', authMiddleware, requireRole([Role.ADMIN]), AuthController.listUsers);
router.post('/users', authMiddleware, requireRole([Role.ADMIN]), AuthController.createUser);
router.patch('/users/:id/role', authMiddleware, requireRole([Role.ADMIN]), AuthController.updateUserRole);
router.delete('/users/:id', authMiddleware, requireRole([Role.ADMIN]), AuthController.deleteUser);

// --- Consultation & Queue Routes ---
router.get('/consultations', authMiddleware, ConsultationController.listQueue);
router.post('/consultations', authMiddleware, requireRole([Role.ENFERMEIRO, Role.MEDICO]), ConsultationController.create);
router.get('/consultations/patient-access', ConsultationController.verifyPatientToken); // Opaque patient access
router.get('/consultations/:id', authMiddleware, ConsultationController.getById);
router.post('/consultations/:id/start', authMiddleware, requireRole([Role.ENFERMEIRO, Role.MEDICO]), ConsultationController.start);
router.post('/consultations/:id/refer', authMiddleware, requireRole([Role.ENFERMEIRO]), ConsultationController.referToDoctor);
router.post('/consultations/:id/finish', authMiddleware, requireRole([Role.ENFERMEIRO, Role.MEDICO]), ConsultationController.finish);
router.post('/consultations/:id/cancel', authMiddleware, requireRole([Role.ENFERMEIRO, Role.MEDICO]), ConsultationController.cancel);
router.get('/consultations/:id/room-token', authMiddleware, requireRole([Role.ENFERMEIRO, Role.MEDICO]), ConsultationController.getRoomToken);
router.post('/consultations/:id/renew-token', authMiddleware, requireRole([Role.ENFERMEIRO, Role.MEDICO]), ConsultationController.renewPatientToken);

// --- Patient Routes ---
router.get('/patients', authMiddleware, requireRole([Role.ENFERMEIRO, Role.MEDICO, Role.ADMIN]), PatientController.list);
router.post('/patients', authMiddleware, requireRole([Role.ENFERMEIRO, Role.MEDICO]), PatientController.create);
router.get('/patients/:id', authMiddleware, PatientController.getById);

// --- Medical Record Routes ---
router.post('/medical-records', authMiddleware, requireRole([Role.ENFERMEIRO, Role.MEDICO]), MedicalRecordController.create);
router.get('/medical-records/:id', authMiddleware, requireRole([Role.ENFERMEIRO, Role.MEDICO]), MedicalRecordController.getById);
router.post('/medical-records/:id/addenda', authMiddleware, requireRole([Role.ENFERMEIRO, Role.MEDICO]), MedicalRecordController.addAddendum);

// --- Audit Log Routes (Admin Only) ---
router.get('/audit-logs', authMiddleware, requireRole([Role.ADMIN]), AuditLogController.list);

export default router;
