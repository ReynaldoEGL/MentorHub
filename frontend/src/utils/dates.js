import { DateTime } from 'luxon';

export const APP_TIMEZONE = import.meta.env.VITE_APP_TIMEZONE || 'America/Mexico_City';
export function inputLocal(value) {
  return DateTime.fromJSDate(value ? new Date(value) : new Date(), { zone: APP_TIMEZONE }).toFormat("yyyy-MM-dd'T'HH:mm");
}
export function inputToIso(value) {
  const date = DateTime.fromISO(value, { zone: APP_TIMEZONE });
  if (!date.isValid) throw new Error('Fecha u hora inválida.');
  return date.toUTC().toISO();
}
export function localDate(value) {
  return DateTime.fromJSDate(value, { zone: APP_TIMEZONE }).toISODate();
}
export function formatDateTime(value) {
  return new Date(value).toLocaleString('es-MX', { timeZone: APP_TIMEZONE });
}
