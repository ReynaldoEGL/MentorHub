import { HttpError } from '../utils/httpError.js';

// Valida y normaliza req.body con un esquema de Zod. Si no cumple, responde 400 con el
// primer mensaje de error (en español) y el código VALIDACION. Si cumple, req.body queda
// con los datos ya limpiados (textos recortados, correos en minúsculas, campos extra descartados).
export function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      return next(new HttpError(400, result.error.issues[0]?.message || 'Los datos enviados no son válidos.', 'VALIDACION'));
    }
    req.body = result.data;
    next();
  };
}
