# MentorHub

Sistema web para gestionar mentorías (tutorías) académicas. Los **mentores** publican su disponibilidad y sus tutorías, los **mentorados** las reservan desde un calendario (o el **administrador** las asigna) y, después de la sesión, mentor y mentorado intercambian **evidencias** y **documentos** con fecha límite dentro de la misma plataforma.

## Roles

| Rol | Qué puede hacer |
|---|---|
| Administrador | Gestiona usuarios y roles, asigna tutorados directamente (queda confirmada), cancela o reprograma, ve estadísticas y exporta CSV con filtros. |
| Mentor | Publica disponibilidad y tutorías, confirma o rechaza solicitudes, cancela o reprograma, marca tutorías como realizadas, registra notas, revisa evidencias y solicita documentos. |
| Mentorado | Consulta el directorio de mentores, reserva tutorías disponibles en el calendario, cancela con anticipación, sube evidencias y entrega los documentos que le solicitan. |

## Flujo de reserva

1. El **mentor** publica una tutoría (tema, modalidad, horario) dentro de su disponibilidad.
2. El **mentorado** la encuentra en *Reservar tutoría* (calendario con filtros por área, mentor y modalidad) o desde el *Directorio de mentores*, y la solicita. La cita queda **solicitada** y el horario se retiene.
3. El **mentor** la **confirma** o la **rechaza**. Si la rechaza, la tutoría vuelve a estar disponible. Ambos reciben notificación (y correo si SMTP está configurado).
4. **Cancelar:** el mentor o el mentorado pueden cancelar con al menos `CANCELLATION_MIN_HOURS` horas de anticipación (24 por defecto). Si cancela el mentorado, la tutoría se libera; si cancela el mentor, se retira. El administrador puede forzar una cancelación tardía.
5. **Reprogramar:** el mentor (con la misma anticipación mínima) y el administrador pueden cambiar el horario directamente. El mentorado cancela y reserva otra tutoría.
6. **Asignación directa:** el administrador puede asignar un tutorado a una tutoría publicada; nace **confirmada**.
7. El historial (*Mis tutorías*) se filtra por estado, fechas y persona; el administrador exporta el CSV con esos mismos filtros. *Mi calendario* muestra las citas propias.

## Tecnologías

- **Backend:** Node.js 22–24, Express 5, PostgreSQL (`pg`), JWT, bcryptjs, Multer, Nodemailer, node-cron.
- **Frontend:** React 19, Vite, React Router, Axios, FullCalendar.
- **Despliegue:** API en Render (`render.yaml`) y frontend en Vercel (`frontend/vercel.json`).

## Estructura

```
MentorHub/
├── backend/
│   ├── migrations/     # SQL de la base de datos (cada archivo se aplica una sola vez, en orden)
│   ├── scripts/        # seed-admin.js
│   ├── src/
│   │   ├── controllers/  routes/  middleware/  services/  utils/  db/  config/
│   └── test/           # pruebas con node --test
├── frontend/
│   └── src/            # páginas, componentes, contexto de autenticación
├── docker-compose.yml  # PostgreSQL local (solo rama develop)
└── render.yaml
```

## Puesta en marcha local

Requisitos: Node.js 22–24 y Docker (o un PostgreSQL propio).

### 1. Base de datos

```bash
docker compose up -d
```

Crea una base PostgreSQL en `localhost:5433` (usuario `mentor`, contraseña `mentor123`, base `mentorhub`).

### 2. Backend (puerto 4000)

```bash
cd backend
cp .env.example .env     # ajusta DATABASE_URL, DATABASE_SSL y JWT_SECRET
npm install
npm run migrate
npm run seed:admin -- "Tu Nombre" admin@correo.com "Password123"
npm run dev
```

En `.env`, para la base de Docker:

```env
DATABASE_URL=postgresql://mentor:mentor123@127.0.0.1:5433/mentorhub
DATABASE_SSL=false
JWT_SECRET=una-clave-larga-de-al-menos-32-caracteres
```

`npm run migrate` aplica solo las migraciones nuevas y las registra en la tabla `schema_migrations`, así que es seguro ejecutarlo en cada despliegue.

Comprueba que funciona en <http://localhost:4000/api/health>.

### 3. Frontend (puerto 5173)

```bash
cd frontend
cp .env.example .env     # VITE_API_URL=http://localhost:4000/api
npm install
npm run dev
```

Abre <http://localhost:5173> e inicia sesión con el administrador creado.

> Los usuarios que se registran desde la página reciben el rol `mentorado`. Para tener un mentor, regístralo y cambia su rol desde **Administración**.

## Variables de entorno (backend)

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | Cadena de conexión a PostgreSQL. |
| `DATABASE_SSL` | `true` para bases en la nube (Render, Neon…); `false` en local. |
| `JWT_SECRET` | **Obligatoria** en todos los entornos: clave de firma de los tokens (mínimo 32 caracteres, distinta del ejemplo). La API no arranca sin ella. |
| `JWT_EXPIRES_IN` | Duración del token (por defecto `8h`). |
| `FRONTEND_URL` | Origen(es) permitidos por CORS, separados por coma. |
| `TRUST_PROXY` | Saltos de proxy en los que confiar para leer la IP real (Render = `1`). Vacío: `1` en producción y ninguno en desarrollo. |
| `APP_TIMEZONE` | Zona horaria institucional (`America/Mexico_City`). |
| `CANCELLATION_MIN_HOURS` | Anticipación mínima para cancelar una tutoría (24). El administrador puede forzar la cancelación. |
| `UPLOAD_DIR` | Carpeta de archivos subidos (`./uploads`). |
| `SMTP_*` | Datos del servidor de correo (opcionales en desarrollo). |

## Despliegue en Render (plan gratuito)

- El servicio se duerme tras ~15 minutos sin tráfico y los recordatorios (cron cada 15 minutos) solo corren mientras está despierto. Al arrancar procesa los recordatorios pendientes, pero para que lleguen a tiempo conviene un monitor externo gratuito (por ejemplo UptimeRobot) que consulte `https://TU-API/api/health` cada 5 minutos.
- El disco del plan gratuito es efímero: los archivos subidos (`UPLOAD_DIR`) se pierden al reiniciar o redesplegar. Para producción real hay que usar almacenamiento externo (S3, Cloudflare R2, etc.).

## Seguridad

- Las contraseñas se guardan con bcrypt y las sesiones usan JWT con expiración (`JWT_EXPIRES_IN`).
- Las entradas de la API se validan con Zod y las consultas SQL son parametrizadas.
- Los archivos subidos se verifican por su contenido real, no solo por la extensión.
- El token de sesión se guarda en `localStorage` del navegador (limitación conocida): si algún día hubiera una falla XSS, podría leerse. Migrar a cookies `httpOnly` requeriría ajustar CORS y agregar protección CSRF.

## Pruebas

```bash
cd backend
npm test
```

## Flujo de trabajo con Git

- `main`: producción. Solo recibe código estable desde `develop`.
- `develop`: integración y desarrollo.
- Ramas de trabajo desde `develop`: `feature/…`, `fix/…`, `refactor/…`, `chore/…`.
- Commits en español con el formato `tipo(alcance): descripción en imperativo`, por ejemplo `fix(citas): aplicar anticipación mínima al cancelar`. Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`.
- Las versiones publicadas en `main` llevan un tag (`v1.0.0`, `v1.1.0`…).
