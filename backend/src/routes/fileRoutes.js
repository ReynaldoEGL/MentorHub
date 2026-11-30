import { Router } from 'express';
import { upload } from '../middleware/upload.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  createEvidence, listEvidence, reviewEvidence, downloadEvidence,
  createDocumentRequest, listDocumentRequests, deliverDocument, reviewDocument, downloadDocument,
} from '../controllers/filesController.js';
const router = Router();
router.post('/citas/:id/evidencias', authenticate, requireRole('mentor', 'mentorado'), upload.single('file'), createEvidence);
router.get('/citas/:id/evidencias', authenticate, listEvidence);
router.patch('/evidencias/:id/revision', authenticate, reviewEvidence);
router.get('/archivos/evidencias/:id', authenticate, downloadEvidence);
router.post('/citas/:id/solicitudes-documentos', authenticate, requireRole('mentor', 'mentorado'), createDocumentRequest);
router.get('/solicitudes-documentos', authenticate, listDocumentRequests);
router.post('/solicitudes-documentos/:id/entrega', authenticate, requireRole('mentor', 'mentorado'), upload.single('file'), deliverDocument);
router.patch('/solicitudes-documentos/:id/revision', authenticate, reviewDocument);
router.get('/archivos/documentos/:id', authenticate, downloadDocument);
export default router;
