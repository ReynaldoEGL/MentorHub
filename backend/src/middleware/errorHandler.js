import { removeUploadedFile } from './upload.js';

export async function errorHandler(error, req, res, next) {
  // Si la petición falló después de que multer guardó un archivo, se borra para no dejar huérfanos.
  await removeUploadedFile(req);
  if (res.headersSent) return next(error);
  const status = error.status || (error.code === 'LIMIT_FILE_SIZE' ? 413 : /^LIMIT_/.test(error.code || '') ? 400 : ['22P02','22007','22008','22001','22003','23514'].includes(error.code) ? 400 : 500);
  if (status >= 500) console.error(error);
  const message = error.code === 'LIMIT_FILE_SIZE'
    ? 'El archivo supera el límite de 10 MB.'
    : status === 500 ? 'Ocurrió un error interno. Intenta nuevamente.' : error.status ? error.message : 'Los datos enviados no son válidos.';
  const body = { message };
  if (typeof error.code === 'string' && /^[A-Z_]+$/.test(error.code) && status < 500) body.code = error.code;
  res.status(status).json(body);
}
