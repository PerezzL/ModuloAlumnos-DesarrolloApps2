# Integración real

Qué hacer cuando el portal deja de depender del CORE falso. Tiene dos partes:

1. **Conectar el portal al CORE real**: qué cambiar el día que CORE tenga un ambiente.
2. **Cuando un módulo confirma su contrato**: qué tocar, módulo por módulo.

El estado de cada contrato (qué está confirmado y qué no) vive en [`integraciones.md`](integraciones.md); este
archivo dice **qué hacer** con cada novedad. Si una confirmación cambia algo de acá, se
actualizan los dos.

## Parte 1 — Conectar el portal al CORE real

### Qué nos tiene que dar CORE

CORE está desplegado en Railway desde sus novedades del 4 de noviembre de 2026. Lo que sigue
pendiente se sigue en la tarjeta "[CORE] Dominio de los portales…" de Trello:

| Dato | Valor |
| --- | --- |
| URL pública del Gateway | `https://core-api-production-e458.up.railway.app` |
| URL del JWKS | `https://core-api-production-e458.up.railway.app/.well-known/jwks.json` |
| `iss` y `aud` de los tokens | `iss`: la URL de la API en Railway (antes `http://localhost:3000`); `aud`: `uadenet`. Visto en un token real: el `iss` no termina en `/` (`jose` compara el valor exacto) |
| URL del WebSocket de notificaciones | _pendiente_; no figura en su OpenAPI. Suponemos `<URL del Gateway>/notifications` |
| Dominio bajo el que se sirven los portales (por la cookie de refresh) | No hace falta: lo resolvemos con el reenvío de auth (ver "Despliegue") |
| Si el Gateway espera una URL pública del BFF o una red compartida | URL pública (proyectos de Railway distintos). Falta que CORE la registre |
| Usuarios de prueba en su ambiente | Hay uno STUDENT, uno TEACHER y uno ADMIN; las credenciales se piden por privado a CORE |
| Límite de pedidos | 100 por minuto por IP de cliente, en toda la API (`x-ratelimit-limit: 100`). Pendiente: si aplica al proxy `/api/v1/{module}/*`, porque todo lo que pide el BFF sale de una sola IP (ver "Del lado de CORE") |
| Prefijo y rutas de cada módulo detrás del Gateway | _pendiente_ (hoy usamos la suposición de [`integraciones.md`](integraciones.md)) |

### Variables que cambian

Ninguna URL está en el código: pasar a CORE real es cambiar estas variables.

| Variable | App | Hoy (CORE falso) | Con CORE real |
| --- | --- | --- | --- |
| `GATEWAY_URL` | BFF | `http://localhost:4000` | `https://core-api-production-e458.up.railway.app` |
| `JWKS_URL` | BFF | `http://localhost:4000/.well-known/jwks.json` | `https://core-api-production-e458.up.railway.app/.well-known/jwks.json` |
| `JWT_ISSUER` | BFF | `http://localhost:4000` | `https://core-api-production-e458.up.railway.app` (a confirmar con un token real) |
| `JWT_AUDIENCE` | BFF | `uadenet` | `uadenet` |
| `PREFIJO_*` | BFF | `/api/v1/{modulo}` | Los mismos: el OpenAPI de CORE registra `student`, `teacher`, `library`, etc. |
| `VITE_GATEWAY_URL` | Front | `http://localhost:4000` | `https://core-api-production-e458.up.railway.app` |
| `VITE_NOTIFICATIONS_URL` | Front | `http://localhost:4000/notifications` | `https://core-api-production-e458.up.railway.app/notifications` (supuesto) |
| `VITE_BIBLIOTECA_URL` | Front | `https://asignia.app/uade-net` | Portal de Biblioteca (Módulo 3) |
| `VITE_EVENTOS_URL` | Front | `https://uadenet-eventos-web.vercel.app` | `https://uadenet-eventos-web.vercel.app` (confirmado por el Módulo 6) |
| `VITE_AUTH_PROXY` | Front | `false` | `true`: login, refresh y logout por el reenvío del nginx (ver "Despliegue") |
| `CORE_URL` | nginx del front | `http://localhost:4000` (no se usa) | `https://core-api-production-e458.up.railway.app`, sin `/` final |

Las `VITE_*` quedan fijas **al compilar** el front: cambiarlas obliga a reconstruirlo
(`npm run build` o una imagen nueva de Docker).

Las variables del CORE falso (`CORE_*`, `STUDENT_SERVICE_URL`, `{MODULO}_SERVICE_URL`,
`WEB_ORIGIN`) dejan de usarse: el CORE falso no se levanta.

### Docker

`docker-compose.yml` sirve solo para el CORE falso: el BFF tiene
`GATEWAY_URL: http://core-falso:4000` fijo y el front se compila con `localhost:4000`. Con CORE
real se usa el despliegue en Railway (ver "Despliegue"), que usa los mismos Dockerfiles.

### Del lado de CORE

- **Registrar nuestro BFF:** hecho (17/11). CORE cargó `STUDENT_SERVICE_URL` sin `/api/v1`
  (`https://uadenet-alumnos-bff.up.railway.app`): el Gateway agrega `/api/v1` solo, así que
  `/api/v1/student/me` llega al BFF como `/api/v1/me`.
- **Timeout:** el BFF tiene que responder antes de los 10 s del Gateway. Ojo con los planes
  de hosting que apagan el servicio por inactividad.
- **Cookie de refresh:** la define CORE. En un login real llegó `refreshToken` con
  `Path=/api/v1/auth`, `HttpOnly`, `SameSite=Lax`, sin `Domain` y sin `Secure`. `up.railway.app`
  está en la Public Suffix List, así que un front en otro subdominio de Railway tampoco es
  el mismo sitio que CORE: la sesión se pierde al recargar. Se resuelve con el reenvío de
  `/api/v1/auth/*` desde el nginx del front (ver "Despliegue"), que funciona porque la cookie
  no fija `Domain`. CORE igual tiene que aceptar el origen del front en su CORS: el resto de
  los pedidos (BFF, saldo, notificaciones, socket) van directo al Gateway.
- **Límite de pedidos:** CORE limita a 100 pedidos por minuto por IP de cliente
  (`TRUST_PROXY_HOPS=1` en Railway). Todo lo que el BFF pide al Gateway sale de la IP del BFF,
  y una sola pantalla puede hacer varios pedidos (el calendario hace tres): si el límite
  aplica al proxy, todos los alumnos juntos comparten esos 100. Hay que preguntarle a CORE
  si el proxy está exento o si pueden darle al BFF un límite propio. Un 429 del Gateway hoy
  llega al alumno como error del módulo.

### Lo que deja de existir

- **Usuarios de prueba** (`v.moreno`, `j.perez`, `suspendido`): se usan los que dé CORE.
- **Controles `/__falso/*`**: no hay fallas simuladas, reset ni notificaciones a demanda.
  Las notificaciones las tienen que generar los módulos reales.
- **Carga pendiente:** el formulario de saldo ofrece "Pago diferido de prueba"
  (`mock-pending`, en `apps/web/src/componentes/CargaSaldo.tsx`), que solo existe en el CORE
  falso. Contra CORE real hay que ocultarlo (todavía no hay una variable para eso).

### Cómo verificar

Recorrer la tarjeta "[Integración] CORE" de Trello y la sección 14 de
[`core/CORE_INTEGRACION.md`](core/CORE_INTEGRACION.md). Como mínimo:

- [ ] `GET /health/live` y `GET /health/ready` del BFF responden.
- [ ] Login con un usuario de CORE y entrada al Home.
- [ ] El `iss` del token coincide exacto con `JWT_ISSUER` (si no, el BFF responde 401 a todo).
- [ ] El token trae el claim `careerIds` y el Perfil muestra la carrera. Si no lo trae, la
      carrera sale de Backoffice (ver [`integraciones.md`](integraciones.md), Módulo 8).
- [ ] Recargar la página no pierde la sesión (cookie de refresh).
- [ ] Una pantalla que pasa por el BFF (Perfil o Calendario) trae datos: prueba que el
      Gateway llega al BFF con `X-User-Id` y que el guard valida los tokens reales.
- [ ] Saldo y movimientos; una carga con `mock-approved`.
- [ ] El socket de notificaciones conecta (sin errores en la consola del navegador).
- [ ] Logout.

### Modo intermedio: un módulo real con el CORE falso

Antes de que CORE tenga ambiente, se puede probar un módulo real con el resto falso: el
CORE falso reenvía ese módulo a su servicio en lugar de responder con la fixture.

```bash
ACADEMIC_SERVICE_URL=http://<servicio-del-modulo-9>/api/v1 npm run dev
```

Vale para `TEACHER`, `DINING`, `STORE`, `EVENTS`, `BACKOFFICE` y `ACADEMIC`, con la base
incluida (ver `.env.example`). Limitación: el token lo firma el CORE falso; si el módulo
valida el JWT contra el JWKS real de CORE, lo va a rechazar, y en ese caso solo sirve si el
módulo confía en los headers `X-User-*` del Gateway.

## Parte 2 — Cuando un módulo confirma su contrato

### Pasos comunes

1. **Registrar:** actualizar [`integraciones.md`](integraciones.md) (estado y detalle) y comentar en la tarjeta
   del módulo en "Esperando a otros módulos".
2. **Rama:** una rama y un PR por integración, con la misma forma de trabajo de los bloques
   ([`AGENTS.md`](../AGENTS.md)).
3. **Fixture primero:** corregirla con la respuesta real y quitarle `.provisional` del
   nombre. Actualizar las referencias en el CORE falso y en los tests
   (`grep -r "<nombre-de-la-fixture>"`).
4. **Tipo de origen:** ajustar el `*.origen.ts` del adaptador (el schema zod de lo que manda
   el módulo).
5. **Mapper:** ajustar el `*.mapper.ts` hasta que pase su `*.mapper.test.ts`.
6. **Contrato:** si se confirma un campo marcado `x-provisional` en [`openapi.yaml`](../openapi.yaml), quitarle
   la marca y correr `npm run gen`. Si nuestro modelo tiene que cambiar, el cambio empieza
   en [`openapi.yaml`](../openapi.yaml).
7. **Decisiones:** revisar las decisiones de [`plan.md`](plan.md) que dependían de la suposición (ver
   cada ficha).
8. **Casos de prueba:** si cambian datos, actualizar [`pruebas.md`](pruebas.md) y [`demo-guide.md`](demo-guide.md).
9. `npm run verify` y probar contra el CORE falso; si el módulo ya está disponible, también
   con el modo intermedio.
10. **Trello:** al cerrar, la tarjeta de "Integración real" del módulo pasa a revisión.

### Fichas por módulo

Rutas relativas a la raíz del repo. Cada adaptador del BFF está en
`apps/bff/src/modulos/<carpeta>/` y tiene `*.origen.ts` (forma del módulo),
`*.mapper.ts` y su test, `*.adapter.ts` (llamadas HTTP) y, a veces, `*.modelo.ts`.
El módulo de mentira de cada uno está en `apps/core-falso/src/modulos/`.

#### CORE

| | |
| --- | --- |
| OpenAPI | https://core-api-production-e458.up.railway.app/docs-json (formas de auth, saldo, notificaciones y errores del Gateway: ya aplicadas) |
| Falta confirmar | Formato del `actionUrl` de cada notificación; que cada módulo sirva sus rutas bajo `/api/v1`; paginación con `cursor` en `/notifications` y `/wallets/me/transactions`; si el límite de 100 pedidos por minuto aplica al proxy |
| Fixtures | `packages/fixtures/core/` (`wallet-me.json` y `transacciones.json` confirmadas; `notificaciones.provisional.json` por el `actionUrl`) |
| Código | Front: `apps/web/src/core/` (`saldo.ts`, `notificaciones.ts`, `cargaSaldo.ts`). Claim `careerIds`: `apps/bff/src/auth/jwt.guard.ts` (`idsDeCarrera`). Errores del Gateway: `apps/bff/src/gateway/gateway.client.ts`, `apps/bff/src/modulos/comun.ts` y `apps/web/src/api/errores.ts` (deciden por status). CORE falso: `saldo.ts`, `notificaciones.ts`, `gateway.ts` |
| Contrato | No toca [`openapi.yaml`](../openapi.yaml): el front consume a CORE directo |
| Si cambian las rutas | Actualizar la tabla "Rutas detrás del Gateway" de [`integraciones.md`](integraciones.md), los `PREFIJO_*` (`.env.example`, `docker-compose.yml`) y el CORE falso |
| Trello | "[CORE] Pedir contracts/openapi.yaml…" (Backlog) e "[Integración] CORE" |

#### Módulo 2 — Docente

| | |
| --- | --- |
| Confirmado | Aviso de nota: `EXAM_RESULT_PUBLISHED`, armado por CORE con `actionUrl` `/student/courses/{courseId}/exams/{examId}` (04/12). Acceso con el token del alumno (03/12) |
| Fixtures | `packages/fixtures/teacher/attendance.json`, `grades.json` (confirmadas; los `courseId` siguen los de las fixtures académicas). `results.json` solo lo sirve el CORE falso: el BFF ya no lee `/results` |
| Adaptador | `apps/bff/src/modulos/docente/`. Lo usa `apps/bff/src/cursadas/` (historial, detalle de cursada y de nota) |
| Front | `apps/web/src/notificaciones/destino.ts` (único lugar que conoce el `actionUrl`; `TEACHER_EXAM_RESULT_PUBLISHED` y `/cursadas/...` quedan solo por avisos viejos); `apps/web/src/cursadas/IndicadorCondicion.tsx` (margen de la alerta) |
| Contrato | `Asistencia`, `NotaResumen`, `NotaDetalle`: confirmados |
| Decisiones | **12**: el `examId` es el `notaId`; un 404 del Módulo 2 cuenta como falla de `DOCENTE`; cada llamada falla por separado; la nota final sale del Módulo 9 (acuerdo I-22, 02/12; antes salía de `/results` del Módulo 2); el nombre del docente sale de Backoffice con `gradedBy` |
| Pruebas y demo | [`pruebas.md`](pruebas.md) "Detalle de cursada y de nota"; [`demo-guide.md`](demo-guide.md) pasos 6 y 7 |
| Trello | "[Módulo 2 · Docente]…", "[Módulos 2 y 9] Fuente única de la nota final" e "[Integración] Módulo 2" |

#### Módulo 3 — Biblioteca

| | |
| --- | --- |
| Confirmado | Destino `https://asignia.app/uade-net/prestamos/{loanId}`. Falta que CORE confirme si el `actionUrl` llega relativo o absoluto (se aceptan los dos) |
| Código | `apps/web/src/notificaciones/destino.ts` (formato del `actionUrl`) y `VITE_BIBLIOTECA_URL` |
| Fixtures | El ítem `LIBRARY_PENALTY_APPLIED` de `packages/fixtures/core/notificaciones.provisional.json` |
| Trello | "[Módulo 3 · Biblioteca]…" (no tiene tarjeta de integración: es solo una redirección) |

#### Módulo 4 — Comedor

| | |
| --- | --- |
| Falta confirmar | Que `siteId` sea el id de sede de Backoffice y que solo lleguen turnos `RESERVED` |
| Fixtures | `packages/fixtures/dining/calendar-me.json`, `calendar-me-vacio.json`; sedes en `backoffice/sites.json` |
| Adaptador | `apps/bff/src/modulos/comedor/`. El nombre de la sede sale de `nombresDeSedes()` del adaptador de Backoffice |
| Pruebas y demo | [`pruebas.md`](pruebas.md) "Calendario"; [`demo-guide.md`](demo-guide.md) paso 4 |
| Trello | "[Módulo 4 · Comedor]…" e "[Integración] Módulo 4" |

#### Módulo 5 — Tienda

| | |
| --- | --- |
| Falta confirmar | Que el `siteId` de las órdenes sea el de Backoffice |
| Fixtures | `packages/fixtures/store/orders-me.json` |
| Adaptador | `apps/bff/src/modulos/tienda/`. Lo usa `apps/bff/src/compras/` |
| Contrato | Parámetro `sede` de `GET /compras` (`x-provisional`): se quita la marca cuando confirmen el `siteId`. Si usaran otro id, el adaptador tendría que traducirlo con `/store/sites` |
| Trello | "[Módulo 5 · Tienda]…" e "[Integración] Módulo 5" |

#### Módulo 6 — Eventos

| | |
| --- | --- |
| Falta confirmar | Si `hasta` es inclusivo con solo la fecha; que CORE derive el `EVENT_REMINDER` de `evento.recordatorio.v1` tomando el link de `data.url` |
| Configuración | `VITE_EVENTOS_URL` = `https://uadenet-eventos-web.vercel.app`, exactamente: sus avisos traen el link absoluto `https://uadenet-eventos-web.vercel.app/eventos/{id}` y otro origen no navega |
| Front | `apps/web/src/notificaciones/destino.ts` acepta `/eventos/{id}` y `/events/{id}` para `EVENT_REMINDER`, `EVENT_RESCHEDULED` y `EVENT_CANCELLED`; si el catálogo deja de usar `/events/`, se puede quitar |
| Fixtures | `packages/fixtures/events/eventos.json` (ya confirmada) |
| Adaptador | `apps/bff/src/modulos/eventos/eventos.adapter.ts` pide hasta el día siguiente para cubrir los dos casos; si `hasta` es inclusivo, se puede simplificar |
| Trello | "[Módulo 6 · Eventos]…" e "[Integración] Módulo 6" |

#### Módulo 8 — Backoffice

| | |
| --- | --- |
| Falta confirmar | Que el backend de Backoffice acepte los tokens del CORE real (la spec BO1 del 02/11 dice que valida los del CORE simulado). Ruta, forma y permisos ya están confirmados: se lee por `/internal/v1` con el token de servicio |
| Variables | `SERVICE_TOKEN_URL`, `SERVICE_CLIENT_ID`, `SERVICE_CLIENT_SECRET` (secreto, lo pasó CORE) y `BACKOFFICE_INTERNAL_URL` |
| Fixtures | `packages/fixtures/backoffice/users.json`; el nombre de la carrera sale de `academic/carreras.provisional.json` (Módulo 9) |
| Adaptador | `apps/bff/src/modulos/backoffice/` (cliente directo en `backoffice.interno.ts`, token en `apps/bff/src/servicio/`). Lo usan `apps/bff/src/perfil/` (que resuelve el nombre de la carrera con el Módulo 9) y `apps/bff/src/inscripcion/` (para el `planId`). Si se manejan varias carreras, ver [`integraciones.md`](integraciones.md) |
| Contrato | `Perfil`: `carrera` y `planId` (`x-provisional`); `nombre`, `apellido` y `legajo` ya están confirmados |
| Decisiones | **11**: sin `planId` de Backoffice, la oferta usa el plan activo de la carrera en el Módulo 9; sin carrera, sale sin materias (`filtradaPorPlan: false`, en `apps/bff/src/inscripcion/inscripcion.service.ts`). Si Backoffice publica `careers`, revisar si el respaldo sigue haciendo falta |
| Pruebas y demo | [`pruebas.md`](pruebas.md) "Home y perfil" e "Inscripción" (caso "Sin plan" con `j.perez`); [`demo-guide.md`](demo-guide.md) pasos 3 y 5 |
| Trello | "[Módulo 8 · Backoffice]…" e "[Integración] Módulo 8" |

#### Módulo 9 — Gestión Académica

| | |
| --- | --- |
| Falta confirmar | Que CORE confirme el pedido del Módulo 9 (rutas y formas); con qué status llegan los rechazos y si van a informar el motivo con un código propio; si `curso.periodo` viene anidado en las inscripciones del alumno; si `numero` del período es siempre el cuatrimestre; acceso con el token del alumno |
| Fixtures | Todas las de `packages/fixtures/academic/` (cursos, materias del plan, carreras, correlatividades, períodos, turnos de examen, inscripciones del alumno, inscripción creada y rechazos). Ya siguen las formas publicadas: al confirmarse, se reemplazan por respuestas reales y se les quita `.provisional` |
| Adaptador | `apps/bff/src/modulos/academico/`. La traducción de rechazos está solo en `academico.mapper.ts` (hoy todo es `INSCRIPCION_RECHAZADA` con el `detail`; la tabla `MOTIVOS` espera códigos por motivo). Lo usan `inscripcion/`, `cursadas/`, `calendario/` y `perfil/` |
| Contrato | `Comision.sede`, `Comision.horarios`, `ProblemaInscripcion.code` (`x-provisional`) |
| Decisiones | **11** (plan del alumno y oferta sin plan) |
| Pendiente propio | T16 (Backlog) queda sin sentido mientras el Módulo 9 use códigos genéricos: el CORE falso ya simula los rechazos con su forma |
| Pruebas y demo | [`pruebas.md`](pruebas.md) "Inscripción" e "Historial"; [`demo-guide.md`](demo-guide.md) pasos 5 y 6 |
| Trello | "[Módulo 9 · Gestión Académica]…", "[Módulos 2 y 9] Fuente única de la nota final" e "[Integración] Módulo 9" |

## Despliegue

En Railway, proyecto `uadenet-alumnos` (propio, no el de CORE), con dos servicios que salen
del mismo repo. El CORE falso y Prism no se despliegan.

| Servicio | Dominio | Dockerfile | Health check | Carpetas que disparan un deploy |
| --- | --- | --- | --- | --- |
| `bff` | `https://uadenet-alumnos-bff.up.railway.app` | `apps/bff/Dockerfile` | `/health/live` (no depende de CORE) | `apps/bff/**`, `packages/**`, `openapi.yaml`, `package*.json` |
| `web` | `https://uadenet-alumnos.up.railway.app` | `apps/web/Dockerfile` (build de Vite servido por nginx) | `/` | `apps/web/**`, `packages/api-types/**`, `openapi.yaml`, `package*.json` |

Los dos se construyen desde la raíz del repo, con reinicio ante fallas. La configuración vive
en cada servicio de Railway (no hay `railway.json`: Railway ya no lo acepta en servicios
nuevos).

### Variables de cada servicio

**`bff`** (en tiempo de ejecución):

| Variable | Valor |
| --- | --- |
| `PORT` y `BFF_PORT` | `3000` (Railway rutea y hace el health check contra `PORT`) |
| `GATEWAY_URL` | `https://core-api-production-e458.up.railway.app` |
| `JWKS_URL` | `https://core-api-production-e458.up.railway.app/.well-known/jwks.json` |
| `JWT_ISSUER` | `https://core-api-production-e458.up.railway.app` |
| `JWT_AUDIENCE` | `uadenet` |
| `PREFIJO_*` | Los de `.env.example` (`/api/v1/teacher`, `/api/v1/dining`, ...) |
| `LOG_LEVEL` | `info` |
| `CORE_SIGNATURE_SECRET` | El secreto de la firma del Gateway que pasó CORE por privado. Lo carga una persona desde el panel de Railway: no va al repo ni al chat |

**`web`**: las `VITE_*` se usan al compilar (Railway pasa las variables del servicio a los
`ARG` del Dockerfile); `PORT` y `CORE_URL`, al arrancar nginx.

| Variable | Valor |
| --- | --- |
| `VITE_GATEWAY_URL` | `https://core-api-production-e458.up.railway.app` |
| `VITE_NOTIFICATIONS_URL` | `https://core-api-production-e458.up.railway.app/notifications` |
| `VITE_BIBLIOTECA_URL` | `https://asignia.app/uade-net` |
| `VITE_EVENTOS_URL` | `https://uadenet-eventos-web.vercel.app` |
| `VITE_AUTH_PROXY` | `true` |
| `PORT` | `8080` |
| `CORE_URL` | `https://core-api-production-e458.up.railway.app` (sin `/` final: nginx recortaría la ruta) |

Cambiar una `VITE_*` obliga a redesplegar `web` (queda fija en el build).

### Reenvío de auth (cookie de refresh)

La cookie de refresh de CORE es `SameSite=Lax`, con `Path=/api/v1/auth` y sin `Domain`, y
`up.railway.app` está en la Public Suffix List: el front en su propio subdominio de Railway no
es el mismo sitio que CORE y la cookie no viajaría en el refresh. Por eso, con
`VITE_AUTH_PROXY=true`, el front llama a `/api/v1/auth/*` en su propio origen y nginx lo
reenvía a `CORE_URL` conservando la ruta (`apps/web/nginx.conf.template`). Para el navegador la
cookie es del dominio del portal.

- Solo se reenvía `/api/v1/auth/`. El BFF, el saldo, las notificaciones y el socket siguen
  yendo directo al Gateway, así que CORE tiene que aceptar el origen del front en su CORS.
- Los login y refresh de todos los alumnos le llegan a CORE desde la IP del front: comparten
  el límite de 100 pedidos por minuto por IP.
- Si CORE pasara la cookie a `SameSite=None; Secure`, alcanza con sacar `VITE_AUTH_PROXY` y
  redesplegar `web`. No conviene: Safari bloquea esas cookies por defecto.

### Paso a paso

Ya hecho para `uadenet-alumnos`; sirve para rearmarlo desde cero.

1. Darle acceso a la Railway App de GitHub al repo. Es privado y de una cuenta personal: lo
   tiene que instalar el dueño (`PerezzL`).
2. Crear el proyecto y los servicios `bff` y `web` vacíos.
3. En cada servicio, cargar Dockerfile, health check y carpetas (tabla de arriba) y las
   variables, antes de conectar el repo: así el primer build ya sale bien.
4. Conectar cada servicio al repo (rama `main`) y generar su dominio público con el puerto de
   su `PORT`.
5. Probar `https://<bff>/health/ready` y abrir `https://<web>`.
6. Pasarle a CORE la URL del BFF con `/api/v1` para `STUDENT_SERVICE_URL`, y el origen del
   front para su CORS.
7. Probar con el usuario de prueba la lista de "Cómo verificar" (arriba).

### Seguridad

CORE pide que el módulo no sea accesible desde afuera. El BFF queda con URL pública (Railway
no comparte red privada entre proyectos), pero solo atiende pedidos firmados por el Gateway
(`X-Core-Signature`): uno directo responde 403 `GATEWAY_SIGNATURE_INVALID`. El health y el
Swagger quedan públicos. Además valida el JWT localmente.
