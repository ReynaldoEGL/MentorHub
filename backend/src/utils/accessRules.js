export function canViewAppointment(user, appointment) {
  return Boolean(user && appointment && (user.role === 'admin' ||
    user.id === appointment.mentor_id || user.id === appointment.mentee_id));
}
export function canEditOffering(user, offering) {
  return Boolean(user && offering && user.role === 'mentor' && user.id === offering.mentor_id);
}
export function canAssignMentee(user) {
  return Boolean(user && user.role === 'admin');
}
export function canResolveRequest(user, appointment) {
  return Boolean(appointment && canAssignMentee(user));
}
export function cancellationActor(user, appointment) {
  return canResolveRequest(user, appointment) ? 'admin' : null;
}
export function canRescheduleAppointment(user, appointment) {
  return canResolveRequest(user, appointment);
}
