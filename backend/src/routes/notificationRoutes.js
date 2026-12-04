import { validateUuidParam } from '../middleware/validate.js';
import { Router } from 'express';
import { listNotifications, markNotificationRead, markAllNotificationsRead } from '../controllers/notificationsController.js';
const router = Router();
router.param('id', validateUuidParam);
router.get('/', listNotifications);
router.patch('/leer-todas', markAllNotificationsRead);
router.patch('/:id/leer', markNotificationRead);
export default router;
