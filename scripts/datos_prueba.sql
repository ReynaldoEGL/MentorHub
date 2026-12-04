-- MentorHub: datos FICTICIOS para la demostración. Ejecutar solo en una base de prueba.
-- Requiere el esquema 001-004 y un administrador ACTIVO existente.
-- No borra ni modifica usuarios reales. No crea administradores ni archivos ficticios.
-- Una segunda ejecución no duplica datos; si ya hay cuentas de este conjunto, no hace nada.
BEGIN;
DO $demo$
DECLARE
  administrator uuid;
  mentor_ids uuid[] := ARRAY[]::uuid[];
  mentee_ids uuid[] := ARRAY[]::uuid[];
  mentor_id_v uuid; mentee_id_v uuid; offer_id uuid; appointment_id_v uuid; request_id_v uuid;
  i integer; j integer; k integer;
  base_date date := (NOW() AT TIME ZONE 'America/Mexico_City')::date;
  start_v timestamptz; end_v timestamptz; due_v timestamptz;
  status_v text; offering_status text; title_v text; modality_v text; location_v text;
  password_v text := crypt('demo1234', gen_salt('bf', 12));
  topics text[] := ARRAY['Álgebra lineal','Cálculo diferencial','Bases de datos','Programación orientada a objetos',
    'Redes de computadoras','Ingeniería de software','Inteligencia artificial','Estadística',
    'Sistemas operativos','Estructuras de datos','Seguridad informática','Investigación de operaciones'];
  first_names text[] := ARRAY['Ana','Diego','Sofía','Mateo','Valeria','Luis','Andrea','Miguel','Elena','Daniel','Lucía','Carlos'];
  last_names text[] := ARRAY['García','López','Martínez','Hernández','Morales','Torres','Ramírez','Sánchez','Díaz','Flores'];
BEGIN
  -- Serializa dos ejecuciones accidentales dentro de esta transacción.
  PERFORM pg_advisory_xact_lock(727002);
  IF EXISTS (SELECT 1 FROM users WHERE email LIKE '%@mentorhub-demo.test') THEN
    RAISE NOTICE 'Los datos de MentorHub Demo ya existen. No se ha modificado nada.';
    RETURN;
  END IF;
  SELECT id INTO administrator FROM users WHERE role='admin' AND is_active ORDER BY created_at, id LIMIT 1;
  IF administrator IS NULL THEN
    RAISE EXCEPTION 'Crea primero un administrador activo. Este script nunca crea ni cambia administradores.';
  END IF;

  FOR i IN 1..12 LOOP
    INSERT INTO users (full_name,email,password_hash,role,is_active)
      VALUES (first_names[i] || ' ' || last_names[1+((i-1)%10)] || ' (Demo Mentor)',
        'mentor' || lpad(i::text,2,'0') || '@mentorhub-demo.test',password_v,'mentor',TRUE)
      RETURNING id INTO mentor_id_v;
    mentor_ids := array_append(mentor_ids,mentor_id_v);
    INSERT INTO mentor_profiles (user_id,areas,description)
      VALUES (mentor_id_v,ARRAY[topics[i],topics[1+(i%12)]],
        'Perfil ficticio de mentoría académica para evaluar la plataforma.');
    FOR k IN 0..6 LOOP
      INSERT INTO availabilities (mentor_id,weekday,start_time,end_time,active_from,active_until)
        VALUES (mentor_id_v,k,'08:00','18:00',base_date-45,base_date+90);
    END LOOP;
  END LOOP;

  FOR i IN 1..60 LOOP
    INSERT INTO users (full_name,email,password_hash,role,is_active)
      VALUES (first_names[1+((i-1)%12)] || ' ' || last_names[1+(((i-1)/12)%10)] || ' (Demo ' || i || ')',
        'tutorado' || lpad(i::text,2,'0') || '@mentorhub-demo.test',password_v,'mentorado',TRUE)
      RETURNING id INTO mentee_id_v;
    mentee_ids := array_append(mentee_ids,mentee_id_v);
  END LOOP;

  FOR i IN 1..12 LOOP
    mentor_id_v := mentor_ids[i];
    FOR j IN 1..24 LOOP
      -- 10 fechas pasadas y 14 futuras. Cada mentor tiene una sola sesión por día;
      -- los grupos de 5 tutorados son disjuntos entre mentores, sin empalmes.
      start_v := ((base_date + CASE WHEN j <= 10 THEN j-12 ELSE j-9 END)
                    + time '09:00' + ((i-1)%4)*interval '1 hour') AT TIME ZONE 'America/Mexico_City';
      end_v := start_v + interval '1 hour';
      title_v := topics[i] || ' - sesión ' || j || ' (Demo)';
      modality_v := CASE WHEN j%2=0 THEN 'en_linea' ELSE 'presencial' END;
      location_v := CASE WHEN modality_v='en_linea' THEN 'Reunión de demostración (sin enlace real)' ELSE 'Aula ' || (100+i) END;
      status_v := CASE WHEN j<=7 THEN 'realizada' WHEN j=8 THEN 'cancelada'
                       WHEN j<=10 THEN 'rechazada' WHEN j=11 THEN 'solicitada'
                       WHEN j<=17 THEN 'confirmada' ELSE NULL END;
      offering_status := CASE WHEN status_v='cancelada' THEN 'cancelada' ELSE 'abierta' END;
      INSERT INTO tutoring_offerings (mentor_id,topic,modality,location_or_link,start_at,end_at,status)
        VALUES (mentor_id_v,title_v,modality_v,location_v,start_v,end_v,offering_status) RETURNING id INTO offer_id;
      IF status_v IS NULL THEN CONTINUE; END IF;
      mentee_id_v := mentee_ids[(i-1)*5 + 1+((j-1)%5)];
      INSERT INTO appointments (mentor_id,mentee_id,start_at,end_at,topic,modality,location_or_link,status,
                                notes,offering_id,assigned_by,assigned_at,reminder_sent)
        VALUES (mentor_id_v,mentee_id_v,start_v,end_v,title_v,modality_v,location_v,status_v,
          CASE WHEN status_v='realizada' THEN 'Se revisaron ejercicios y se acordó practicar los temas pendientes.' ELSE NULL END,
          offer_id,CASE WHEN status_v IN ('realizada','confirmada','cancelada') THEN administrator ELSE NULL END,
          CASE WHEN status_v IN ('realizada','confirmada','cancelada') THEN LEAST(NOW(),start_v-interval '1 day') ELSE NULL END,
          status_v='realizada') RETURNING id INTO appointment_id_v;
      INSERT INTO tutoring_assignment_audit (appointment_id,offering_id,actor_id,mentee_id,action,details)
        VALUES (appointment_id_v,offer_id,CASE WHEN status_v='solicitada' THEN mentee_id_v ELSE administrator END,mentee_id_v,
          CASE WHEN status_v='rechazada' THEN 'rechazada' WHEN status_v='cancelada' THEN 'cancelada'
               WHEN status_v='solicitada' THEN 'reservada' ELSE 'asignada' END,
          jsonb_build_object('demo',true));
      INSERT INTO notifications (user_id,type,message,resource_type,resource_id,is_read)
        VALUES (mentor_id_v,'demo_tutoria','Sesión de demostración: '||title_v,'appointment',appointment_id_v,j%3=0),
               (mentee_id_v,'demo_tutoria','Consulta tu sesión: '||title_v,'appointment',appointment_id_v,j%3=0);
      IF status_v IN ('realizada','confirmada') THEN
        FOR k IN 1..2 LOOP
          due_v := CASE WHEN j<=4 THEN NOW()-interval '2 days' ELSE NOW()+((j%7)+1)*interval '1 day' END;
          INSERT INTO document_requests (appointment_id,requester_id,recipient_id,title,description,due_at,status)
            VALUES (appointment_id_v, CASE WHEN k=1 THEN mentor_id_v ELSE mentee_id_v END,
              CASE WHEN k=1 THEN mentee_id_v ELSE mentor_id_v END,
              CASE WHEN k=1 THEN 'Ejercicios de práctica (Demo)' ELSE 'Material de consulta (Demo)' END,
              'Documento de prueba; sube un archivo real desde la interfaz para completar la entrega.',
              due_v,CASE WHEN due_v<NOW() THEN 'vencido' ELSE 'pendiente' END)
            RETURNING id INTO request_id_v;
          INSERT INTO notifications (user_id,type,message,resource_type,resource_id)
            VALUES (CASE WHEN k=1 THEN mentee_id_v ELSE mentor_id_v END,'documento_solicitado',
              'Tienes una solicitud de documento de demostración.','document_request',request_id_v);
        END LOOP;
      END IF;
    END LOOP;
  END LOOP;
  RAISE NOTICE 'Demo creada: 12 mentores, 60 tutorados, 288 ofertas, 204 citas y 312 solicitudes de documentos.';
END
$demo$;
COMMIT;

-- Resumen del conjunto de datos, no del resto de tu base.
SELECT role, COUNT(*) AS cantidad FROM users WHERE email LIKE '%@mentorhub-demo.test' GROUP BY role ORDER BY role;
SELECT a.status, COUNT(*) AS citas FROM appointments a JOIN users u ON u.id=a.mentor_id
  WHERE u.email LIKE '%@mentorhub-demo.test' GROUP BY a.status ORDER BY a.status;
SELECT COUNT(*) AS ofertas FROM tutoring_offerings o JOIN users u ON u.id=o.mentor_id WHERE u.email LIKE '%@mentorhub-demo.test';
SELECT dr.status, COUNT(*) AS solicitudes FROM document_requests dr JOIN users u ON u.id=dr.requester_id
  WHERE u.email LIKE '%@mentorhub-demo.test' GROUP BY dr.status ORDER BY dr.status;
