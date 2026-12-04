import multer from 'multer';
import { mkdir, readFile, unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { basename, extname, resolve } from 'node:path';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';
import { matchesDeclaredType } from '../utils/fileSignature.js';

const allowed = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

await mkdir(resolve(process.cwd(), env.uploadDir), { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, callback) => callback(null, resolve(process.cwd(), env.uploadDir)),
  filename: (req, file, callback) => callback(null, `${randomUUID()}${extname(file.originalname).toLowerCase()}`),
});

export const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 4, parts: 5, fieldSize: 8192 },
  fileFilter(req, file, callback) {
    const extensions = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.docx']);
    if (!allowed.has(file.mimetype) || !extensions.has(extname(file.originalname).toLowerCase())) return callback(new HttpError(400, 'Tipo de archivo no permitido. Usa PDF, JPG, PNG o DOCX.'));
    callback(null, true);
  },
});

// Se ejecuta después de multer: comprueba que el contenido real del archivo corresponda
// al tipo declarado. Si no coincide, borra el archivo y rechaza la petición.
export async function verifyUploadedFile(req, res, next) {
  if (!req.file) return next();
  try {
    const content = await readFile(req.file.path);
    if (!matchesDeclaredType(content, req.file.mimetype, extname(req.file.originalname))) {
      await unlink(req.file.path).catch(() => {});
      req.file = undefined;
      throw new HttpError(400, 'El contenido del archivo no coincide con su tipo. Sube un PDF, JPG, PNG o DOCX válido.');
    }
    next();
  } catch (error) { next(error); }
}

// Los controladores la llaman cuando el archivo ya quedó registrado en la base de datos,
// para que el manejador de errores no lo borre si algo falla después.
export function keepUploadedFile(req) {
  req.keepUploadedFile = true;
}

export async function removeUploadedFile(req) {
  if (req.file?.path && !req.keepUploadedFile) await unlink(req.file.path).catch(() => {});
}

// Ruta absoluta del archivo guardado. Se resuelve con el nombre almacenado y la carpeta
// configurada (no con la ruta guardada en la base) para que siga funcionando si la
// carpeta cambia de lugar y para no confiar en rutas arbitrarias.
export function storedFilePath(storedName) {
  return resolve(process.cwd(), env.uploadDir, basename(String(storedName)));
}
