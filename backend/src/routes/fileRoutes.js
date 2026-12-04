import { documentRequestSchema, documentReviewSchema, evidenceReviewSchema } from '../validation/schemas.js';
import { validateBody, validateUuidParam } from '../middleware/validate.js';
import { Router } from 'express';
import { upload, verifyUploadedFile } from '../middleware/upload.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import {
  createEvidence, listEvidence, reviewEvidence, downloadEvidence,
  createDocumentRequest, listDocumentRequests, deliverDocument, reviewDocument, downloadDocument,
} from '../controllers/filesController.js';
const router = Router();
router.param('id', validateUuidParam);
router.post('/citas/:id/evidencias', authenticate, requireRole('mentor', 'mentorado'), upload.single('file'), verifyUploadedFile, createEvidence);
router.get('/citas/:id/evidencias', authenticate, listEvidence);
router.patch('/evidencias/:id/revision', authenticate, validateBody(evidenceReviewSchema), reviewEvidence);
router.get('/archivos/evidencias/:id', authenticate, downloadEvidence);
router.post('/citas/:id/solicitudes-documentos', authenticate, requireRole('mentor', 'mentorado'), validateBody(documentRequestSchema), createDocumentRequest);
router.get('/solicitudes-documentos', authenticate, listDocumentRequests);
router.post('/solicitudes-documentos/:id/entrega', authenticate, requireRole('mentor', 'mentorado'), upload.single('file'), verifyUploadedFile, deliverDocument);
router.patch('/solicitudes-documentos/:id/revision', authenticate, validateBody(documentReviewSchema), reviewDocument);
router.get('/archivos/documentos/:id', authenticate, downloadDocument);
export default router;
