import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { validateBody, validateUuidParam } from '../middleware/validate.js';
import { offeringSchema, assignSchema } from '../validation/schemas.js';
import {
  listOfferings, listAssignableMentees, createOffering,
  updateOffering, cancelOffering, assignOffering, listAvailableOfferings,
} from '../controllers/tutoringController.js';

const router = Router();
router.param('id', validateUuidParam);
router.get('/', requireRole('mentor', 'admin'), listOfferings);
router.get('/tutorados', requireRole('admin'), listAssignableMentees);
router.get('/disponibles', requireRole('mentorado', 'admin'), listAvailableOfferings);
router.post('/', requireRole('mentor'), validateBody(offeringSchema), createOffering);
router.put('/:id', requireRole('mentor'), validateBody(offeringSchema), updateOffering);
router.delete('/:id', requireRole('mentor'), cancelOffering);
router.post('/:id/reservar', (req, res) => res.status(403).json({ message: 'Solo administración puede asignar tutorías.' }));
router.post('/:id/asignar', requireRole('admin'), validateBody(assignSchema), assignOffering);
export default router;
