export const APPOINTMENT_TRANSITIONS = Object.freeze({
  solicitada: ['confirmada', 'rechazada', 'cancelada'],
  confirmada: ['realizada', 'cancelada'],
  rechazada: [],
  cancelada: [],
  realizada: [],
});

export function canTransitionAppointment(currentStatus, nextStatus) {
  return (APPOINTMENT_TRANSITIONS[currentStatus] || []).includes(nextStatus);
}

// Horas que faltan para el inicio (negativo si ya comenzó). NaN si la fecha no es válida.
export function hoursUntil(startAt, now = new Date()) {
  return (new Date(startAt).getTime() - new Date(now).getTime()) / (60 * 60 * 1000);
}

export function canCancelAppointment(startAt, now = new Date(), minimumHours = 24) {
  const start = new Date(startAt).getTime();
  const current = new Date(now).getTime();
  return Number.isFinite(start) && Number.isFinite(current) && start - current >= minimumHours * 60 * 60 * 1000;
}

// Estados en los que una cita "ocupa" su tutoría publicada. Una cita rechazada o cancelada
// libera la tutoría para que otro mentorado (o el mismo) pueda reservarla.
export const HOLDING_STATUSES = ['solicitada', 'confirmada', 'realizada'];
export const HOLDING_STATUSES_SQL = HOLDING_STATUSES.map((status) => `'${status}'`).join(', ');

// Texto de la notificación cuando cambia el estado de una tutoría.
export function statusChangeMessage(status, topic, actorLabel) {
  const verbs = {
    confirmada: 'confirmó', rechazada: 'rechazó', cancelada: 'canceló', realizada: 'marcó como realizada',
  };
  return `${actorLabel} ${verbs[status] || 'actualizó'} la tutoría "${topic}".`;
}
