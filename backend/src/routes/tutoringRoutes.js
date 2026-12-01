import { Router } from 'express';
import { requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { offeringSchema, assignSchema } from '../validation/schemas.js';
import {
  listOfferings, listAssignableMentees, createOffering,
  updateOffering, cancelOffering, assignOffering,
} from '../controllers/tutoringController.js';

const router = Router();
router.get('/', requireRole('mentor', 'admin'), listOfferings);
router.get('/tutorados', requireRole('admin'), listAssignableMentees);
router.post('/', requireRole('mentor'), validateBody(offeringSchema), createOffering);
router.put('/:id', requireRole('mentor'), validateBody(offeringSchema), updateOffering);
router.delete('/:id', requireRole('mentor'), cancelOffering);
router.post('/:id/asignar', requireRole('admin'), validateBody(assignSchema), assignOffering);
export default router;
