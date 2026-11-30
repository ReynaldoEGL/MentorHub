// Valores de ejemplo que nunca deben usarse como clave real.
const PLACEHOLDERS = new Set([
  'replace-with-at-least-32-random-characters',
  'local-development-secret-change-before-deploy',
]);

// Devuelve un mensaje de error si el secreto de JWT no es seguro, o null si está bien.
export function validateJwtSecret(secret) {
  if (!secret) return 'JWT_SECRET no está configurado. Define una clave aleatoria en backend/.env.';
  if (secret.length < 32) return 'JWT_SECRET debe tener al menos 32 caracteres.';
  if (PLACEHOLDERS.has(secret)) return 'JWT_SECRET sigue con el valor de ejemplo. Cámbialo por una clave aleatoria propia.';
  return null;
}
