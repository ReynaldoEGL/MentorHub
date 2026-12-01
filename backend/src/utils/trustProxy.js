// Detrás de un proxy inverso (Render, Vercel, nginx) Express debe confiar en el
// encabezado X-Forwarded-For; de lo contrario todas las peticiones parecen venir
// de la IP del proxy y el límite de intentos se comparte entre todos los usuarios.
//
// TRUST_PROXY acepta: un número de saltos ("1"), "true"/"false", o vacío.
// Vacío: en producción confía en 1 salto (Render) y en desarrollo no confía en ninguno.
export function parseTrustProxy(value, nodeEnv = 'development') {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === '') return nodeEnv === 'production' ? 1 : false;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  const hops = Number(raw);
  if (Number.isInteger(hops) && hops >= 0) return hops === 0 ? false : hops;
  throw new Error('TRUST_PROXY debe ser un número entero, true o false.');
}
