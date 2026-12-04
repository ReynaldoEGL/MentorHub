import { isDate } from '../utils/dateParams.js';
import { z } from 'zod';

// Mensajes en español: el frontend los muestra tal cual.
const text = (message) => z.string({ error: message });
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const email = text('Ingresa un correo válido.')
  .trim().toLowerCase()
  .max(180, 'El correo es demasiado largo.')
  .email('Ingresa un correo válido.');

// bcrypt solo usa los primeros 72 bytes: se rechaza lo que se truncaría en silencio.
const newPassword = text('La contraseña debe tener al menos 8 caracteres.')
  .min(8, 'La contraseña debe tener al menos 8 caracteres.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'La contraseña no puede superar los 72 bytes.');

export const uuid = (message = 'Identificador no válido.') => text(message).regex(uuidPattern, message);

export const registerSchema = z.object({
  full_name: text('El nombre debe tener entre 3 y 140 caracteres.')
    .trim().min(3, 'El nombre debe tener entre 3 y 140 caracteres.').max(140, 'El nombre debe tener entre 3 y 140 caracteres.'),
  email,
  password: newPassword,
});

// En el inicio de sesión no se revisa el formato: solo que lleguen los dos datos.
export const loginSchema = z.object({
  email: text('Ingresa tu correo.').trim().toLowerCase().min(1, 'Ingresa tu correo.').max(254, 'Correo o contraseña incorrectos.'),
  password: text('Ingresa tu contraseña.').min(1, 'Ingresa tu contraseña.').max(200, 'Correo o contraseña incorrectos.'),
});

export const forgotPasswordSchema = z.object({
  email: text('Ingresa tu correo.').trim().toLowerCase().min(1, 'Ingresa tu correo.').max(254, 'Ingresa un correo válido.'),
});

export const resetPasswordSchema = z.object({
  token: text('El token o la contraseña no cumplen los requisitos.')
    .min(32, 'El token o la contraseña no cumplen los requisitos.').max(200, 'El token o la contraseña no cumplen los requisitos.'),
  password: newPassword,
});

const instant = (message) => text(message).refine(value => z.iso.datetime({ offset: true }).safeParse(value).success && Number.isFinite(Date.parse(value)), message);
// Tutoría individual. Las fechas se revisan después con validateSessionTimes (reglas de negocio).
export const offeringSchema = z.object({
  topic: text('El tema debe tener entre 3 y 180 caracteres.')
    .trim().min(3, 'El tema debe tener entre 3 y 180 caracteres.').max(180, 'El tema debe tener entre 3 y 180 caracteres.'),
  modality: z.enum(['presencial', 'en_linea'], { error: 'Selecciona una modalidad válida.' }),
  location_or_link: text('El lugar o enlace no es válido.').trim().max(2000, 'El lugar o enlace no puede superar 2000 caracteres.').optional().default(''),
  start_at: instant('Indica la fecha y hora de inicio.'),
  end_at: instant('Indica la fecha y hora de término.'),
});

export const assignSchema = z.object({ mentee_id: uuid('Selecciona un tutorado válido.') });

export const roleSchema = z.object({
  role: z.enum(['admin', 'mentor', 'mentorado'], { error: 'El rol indicado no es válido.' }),
});

export const activeSchema = z.object({
  is_active: z.boolean({ error: 'El estado activo debe ser verdadero o falso.' }),
});

export const appointmentStatusSchema = z.object({
  status: z.enum(['solicitada', 'confirmada', 'rechazada', 'cancelada', 'realizada'], { error: 'El estado indicado no es válido.' }),
  force: z.boolean({ error: 'force debe ser verdadero o falso.' }).optional(),
});

export const rescheduleSchema = z.object({
  start_at: instant('Indica un inicio válido con zona horaria.'),
  end_at: instant('Indica un fin válido con zona horaria.'),
});
export const notesSchema = z.object({ notes: text('Las notas no son válidas.').trim().max(5000, 'Las notas no pueden superar 5000 caracteres.') });
export const profileSchema = z.object({ full_name: text('Indica tu nombre.').trim().min(3).max(140) });
export const mentorProfileSchema = z.object({
  areas: z.union([z.string().max(3000), z.array(z.string().trim().min(1).max(150)).max(20)]),
  description: z.string().trim().max(1500).default(''),
});
const dateOnly = z.string().refine(isDate, 'Fecha no válida.').nullish();
const timeOnly = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Hora no válida.');
export const availabilitySchema = z.object({
  weekday: z.number().int().min(0).max(6).nullish(),
  specific_date: dateOnly, active_from: dateOnly, active_until: dateOnly,
  start_time: timeOnly, end_time: timeOnly,
}).refine(value => (value.weekday != null) !== (value.specific_date != null), 'Selecciona un día recurrente o fecha específica.')
  .refine(value => value.start_time < value.end_time, 'La hora final debe ser posterior a la inicial.')
  .refine(value => !value.active_from || !value.active_until || value.active_from <= value.active_until, 'Vigencia inválida.');
export const documentRequestSchema = z.object({
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(1500).default(''),
  due_at: instant('Indica una fecha límite válida.'),
});
export const documentReviewSchema = z.object({
  status: z.enum(['aceptado','rechazado']), comment: z.string().trim().max(1000).default(''),
  delivery_version: uuid('La versión de entrega es obligatoria.'),
}).refine(value => value.status !== 'rechazado' || value.comment.length >= 3, 'Explica qué debe corregirse.');
export const evidenceReviewSchema = z.object({
  status: z.enum(['aprobada','correccion']), comment: z.string().trim().max(1000).default(''),
}).refine(value => value.status !== 'correccion' || value.comment.length >= 3, 'Explica qué debe corregirse.');
