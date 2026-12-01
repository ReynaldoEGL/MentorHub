// Las decisiones de acceso se basan en el usuario obtenido por JWT y consultado en PostgreSQL.
// Nunca se confía en un rol enviado desde el frontend.
export function canViewAppointment(user, appointment) {
  return Boolean(user && appointment && (user.role === 'admin' ||
    (user.role === 'mentor' && user.id === appointment.mentor_id) ||
    (user.role === 'mentorado' && user.id === appointment.mentee_id)));
}

export function canEditOffering(user, offering) {
  return Boolean(user && offering && user.role === 'mentor' && user.id === offering.mentor_id);
}

export function canAssignMentee(user) {
  return Boolean(user && user.role === 'admin');
}

export function canReserveOffering(user) {
  return Boolean(user && user.role === 'mentorado');
}

// Confirmar o rechazar una solicitud: solo el mentor de la cita.
export function canResolveRequest(user, appointment) {
  return Boolean(user && appointment && user.role === 'mentor' && user.id === appointment.mentor_id);
}

// Quién cancela: 'admin', 'mentor' o 'mentorado' (solo si participa en la cita); null si no puede.
export function cancellationActor(user, appointment) {
  if (!user || !appointment) return null;
  if (user.role === 'admin') return 'admin';
  if (user.role === 'mentor' && user.id === appointment.mentor_id) return 'mentor';
  if (user.role === 'mentorado' && user.id === appointment.mentee_id) return 'mentorado';
  return null;
}

// Reprogramar directamente: administración o el mentor de la cita. El mentorado cancela y reserva otra.
export function canRescheduleAppointment(user, appointment) {
  return Boolean(user && appointment && (user.role === 'admin' ||
    (user.role === 'mentor' && user.id === appointment.mentor_id)));
}

// Si cancela el mentorado, la tutoría publicada queda libre para otra reserva.
// Si cancela el mentor o administración, la tutoría se retira del catálogo.
export function cancellationFreesOffering(actor) {
  return actor === 'mentorado';
}
