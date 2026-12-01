import dotenv from 'dotenv';
import { parseTrustProxy } from '../utils/trustProxy.js';
dotenv.config();

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL,
  databaseSsl: process.env.DATABASE_SSL === 'true',
  jwtSecret: process.env.JWT_SECRET || 'local-development-secret-change-before-deploy',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  frontendUrls: (process.env.FRONTEND_URL || 'http://localhost:5173').split(',').map((v) => v.trim()),
  timezone: process.env.APP_TIMEZONE || 'America/Mexico_City',
  cancellationMinHours: Number(process.env.CANCELLATION_MIN_HOURS || 24),
  uploadDir: process.env.UPLOAD_DIR || './uploads',
  trustProxy: parseTrustProxy(process.env.TRUST_PROXY, process.env.NODE_ENV || 'development'),
};

if (!Number.isFinite(env.cancellationMinHours) || env.cancellationMinHours < 0) {
  throw new Error('CANCELLATION_MIN_HOURS debe ser un número mayor o igual a 0.');
}
if (env.nodeEnv === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
  throw new Error('JWT_SECRET debe tener al menos 32 caracteres en producción.');
}
if (!env.databaseUrl) {
  console.warn('DATABASE_URL no está configurada. La API no podrá consultar PostgreSQL.');
}
