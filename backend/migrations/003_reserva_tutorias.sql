-- Reserva de tutorías por el mentorado.
--
-- 1) Antes, una tutoría publicada solo podía tener UNA cita en toda su vida, aunque se
--    cancelara. Ahora el mentor puede rechazar una solicitud (o el mentorado cancelar) y la
--    tutoría vuelve a quedar libre, así que la unicidad se aplica solo a las citas "activas".
DROP INDEX IF EXISTS ux_appointments_one_assignment_per_offering;
CREATE UNIQUE INDEX IF NOT EXISTS ux_appointments_active_per_offering
  ON appointments (offering_id)
  WHERE offering_id IS NOT NULL AND status IN ('solicitada', 'confirmada', 'realizada');

-- 2) La bitácora registra las nuevas acciones del flujo de reserva.
ALTER TABLE tutoring_assignment_audit DROP CONSTRAINT IF EXISTS tutoring_assignment_audit_action_check;
ALTER TABLE tutoring_assignment_audit ADD CONSTRAINT tutoring_assignment_audit_action_check
  CHECK (action IN ('asignada', 'reservada', 'confirmada', 'rechazada', 'cancelada', 'reprogramada',
                    'confirmada_legacy', 'rechazada_legacy'));

-- 3) Índice para listar tutorías disponibles por fecha.
CREATE INDEX IF NOT EXISTS ix_tutoring_offerings_open_start
  ON tutoring_offerings (start_at) WHERE status = 'abierta';
