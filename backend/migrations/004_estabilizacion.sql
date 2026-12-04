-- Nuevas columnas, sin eliminar ni reescribir datos existentes.
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE document_deliveries ADD COLUMN IF NOT EXISTS version_id UUID NOT NULL DEFAULT gen_random_uuid();
CREATE INDEX IF NOT EXISTS idx_document_requests_appointment ON document_requests (appointment_id, due_at);
CREATE INDEX IF NOT EXISTS idx_password_resets_token ON password_resets (token_hash);
