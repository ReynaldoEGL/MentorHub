import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validateBody, validateUuidParam } from '../middleware/validate.js';
import {
  registerSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema, roleSchema, activeSchema, profileSchema, mentorProfileSchema,
} from '../validation/schemas.js';
import { register, login, me, forgotPassword, resetPassword } from '../controllers/authController.js';
import { updateOwnProfile, listUsers, changeUserRole, setUserActive } from '../controllers/usersController.js';
import { listMentors, listMentorAreas, getMentor, updateMentorProfile, getOwnMentorProfile } from '../controllers/mentorsController.js';
import availabilityRoutes from './availabilityRoutes.js';
import appointmentRoutes from './appointmentRoutes.js';
import fileRoutes from './fileRoutes.js';
import notificationRoutes from './notificationRoutes.js';
import adminRoutes from './adminRoutes.js';
import tutoringRoutes from './tutoringRoutes.js';

const router = Router();
router.param('id', validateUuidParam);

router.post('/auth/register', validateBody(registerSchema), register);
router.post('/auth/login', validateBody(loginSchema), login);
router.post('/auth/forgot-password', validateBody(forgotPasswordSchema), forgotPassword);
router.post('/auth/reset-password', validateBody(resetPasswordSchema), resetPassword);
router.get('/auth/me', authenticate, me);
router.patch('/users/me', authenticate, validateBody(profileSchema), updateOwnProfile);
router.get('/mentores', authenticate, requireRole('admin', 'mentorado'), listMentors);
router.get('/mentores/areas', authenticate, requireRole('admin', 'mentorado'), listMentorAreas);
router.get('/mentores/me/perfil', authenticate, requireRole('mentor'), getOwnMentorProfile);
router.get('/mentores/:id', authenticate, requireRole('admin', 'mentorado'), getMentor);
router.put('/mentores/me/perfil', authenticate, requireRole('mentor'), validateBody(mentorProfileSchema), updateMentorProfile);
router.use('/disponibilidad', authenticate, availabilityRoutes);
router.use('/tutorias', authenticate, tutoringRoutes);
router.use('/citas', authenticate, appointmentRoutes);
// Las rutas de archivos aplican `authenticate` por ruta (ver fileRoutes.js): montarlas
// con authenticate en '/' haría que cualquier URL inexistente respondiera 401 en vez de 404.
router.use('/', fileRoutes);
router.use('/notificaciones', authenticate, notificationRoutes);
router.use('/admin', authenticate, requireRole('admin'), adminRoutes);
router.get('/admin/usuarios', authenticate, requireRole('admin'), listUsers);
router.patch('/admin/usuarios/:id/rol', authenticate, requireRole('admin'), validateBody(roleSchema), changeUserRole);
router.patch('/admin/usuarios/:id/activo', authenticate, requireRole('admin'), validateBody(activeSchema), setUserActive);

export default router;
