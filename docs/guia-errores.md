# Guía rápida de errores

Documento interno (no va en la entrega). Qué revisar ante un error en el portal, en local o en
producción. Está armada para buscar, no para leer de corrido: ir directo a la sección que
corresponda.

1. [Triage del primer minuto](#1-triage-del-primer-minuto)
2. [Por `code` de error](#2-por-code-de-error)
3. [Por síntoma en pantalla](#3-por-síntoma-en-pantalla)
4. [Por módulo externo](#4-por-módulo-externo)
5. [Herramientas de diagnóstico](#5-herramientas-de-diagnóstico)
6. [Recetas de arreglo rápido](#6-recetas-de-arreglo-rápido)
7. [Reglas que no se rompen en un arreglo apurado](#7-reglas-que-no-se-rompen-en-un-arreglo-apurado)

---

## 1. Triage del primer minuto

**Paso 1 — Leer la pantalla.** Las pantallas de error muestran título, mensaje y el
**código para reportar** (= `X-Correlation-Id`). Anotarlo.

**Paso 2 — DevTools → Network.** Buscar el pedido en rojo y mirar:

- La URL: `/api/v1/student/...` es nuestro BFF; `/api/v1/auth`, `/wallets`, `/notifications`
  es CORE directo (no pasa por el BFF).
- El status y el cuerpo (problem+json): `code`, `modulo`, `detail`, `correlationId`.

**Paso 3 — Decidir quién falló:**

| Lo que se ve | Quién | Ir a |
| --- | --- | --- |
| Error de red / CORS, sin status | Front, DNS o Gateway caído | `curl` a los health ([§5](#5-herramientas-de-diagnóstico)) |
| Cuerpo **con** `modulo` (`GESTION_ACADEMICA`, `DOCENTE`…) | Ese módulo externo, visto desde el BFF | [§4](#4-por-módulo-externo) y logs del BFF |
| `code` nuestro sin `modulo` (`SOLICITUD_INVALIDA`, `RANGO_INVALIDO`, `ERROR_INTERNO`) | Nuestro BFF | [§2](#2-por-code-de-error) y logs del BFF |
| `code` que empieza con `GATEWAY_` en un `/api/v1/student/*` | CORE no llegó a nuestro BFF (BFF caído o mal configurado en el Gateway) | `curl` a `/health/ready` del BFF |
| `code` de CORE (`WALLET_*`, `AUTH_*` en login) en rutas de CORE | CORE | Contrato de CORE (`docs/core/CORE_INTEGRACION.md`) |
| 200 pero datos raros o vacíos | Datos del módulo, o el mapper | [§3](#3-por-síntoma-en-pantalla) |

**Paso 4 — Si es en producción:** rastrear el correlationId con el skill `/correlation-id`
(logs del `bff` en Railway).

---

## 2. Por `code` de error

Todos salen como `application/problem+json` desde el
[`ProblemaFilter`](../apps/bff/src/comun/problema.filter.ts).

### Seguridad y sesión

| Status · `code` | Cuándo | Dónde se genera | Qué revisar |
| --- | --- | --- | --- |
| 401 `AUTH_TOKEN_INVALID` | Sin `Bearer`, firma/issuer/audience/expiración mal, `X-User-Id` distinto del `sub` | [jwt.guard.ts](../apps/bff/src/auth/jwt.guard.ts) | `JWKS_URL`, `JWT_ISSUER`, `JWT_AUDIENCE` del BFF. Si CORE reinició, el guard recarga el JWKS solo (espera 30 s entre recargas) |
| 401 `AUTH_TOKEN_INVALID` | El Gateway le rechazó al BFF el token del alumno al llamar a un módulo | [gateway.client.ts](../apps/bff/src/gateway/gateway.client.ts) (`en401`) | Token vencido entre el pedido y la llamada; el front refresca y repite una vez |
| 403 `GATEWAY_SIGNATURE_INVALID` | El pedido no trae una firma válida del Gateway o el timestamp tiene más de 5 min | [firma.guard.ts](../apps/bff/src/auth/firma.guard.ts), [firma.ts](../apps/bff/src/auth/firma.ts) | `CORE_SIGNATURE_SECRET` igual al de CORE. Reloj del servidor. Pedido directo al BFF salteando el Gateway |

Es 403 y no 401 a propósito: un 401 haría que el front intente refrescar la sesión.

### Fallas de módulos (las traduce [pedido.ts](../apps/bff/src/gateway/pedido.ts))

| Status · `code` | Qué respondió el Gateway / módulo | Qué revisar |
| --- | --- | --- |
| 503 `UPSTREAM_UNAVAILABLE` | Sin conexión, 503 (circuito abierto o módulo sin configurar) o 429 | El módulo está caído o CORE no lo tiene configurado. Probar la ruta por el Gateway con `curl` |
| 502 `UPSTREAM_INVALID` | 502 del Gateway (el módulo no responde), otro 5xx, un 2xx que no es JSON, **o un JSON que no pasa el schema zod del `origen`** | El `detail` dice cuál: "Forma inesperada en `campo`: …" = **el módulo cambió su respuesta** → [receta 6.1](#61-un-módulo-cambió-un-campo). "El módulo respondió 4xx" = un 4xx que el adaptador no esperaba |
| 504 `UPSTREAM_TIMEOUT` | El módulo tardó más de `GATEWAY_TIMEOUT_MS` (8 s por defecto, menos que los 10 s del Gateway) | Lentitud del módulo. No se reintenta solo |

En el CORE real, un módulo caído da **502** hasta que se abre el circuito (5 fallas
seguidas) y recién ahí 503. Por eso un módulo caído suele aparecer como "Respuesta inesperada".

### Negocio y parámetros

| Status · `code` | Cuándo | Dónde se genera |
| --- | --- | --- |
| 400 `SOLICITUD_INVALIDA` | Parámetro faltante o mal formado (por ejemplo, `cursoId` vacío o fecha inválida) | [comun/parametros.ts](../apps/bff/src/comun/parametros.ts) |
| 400 `RANGO_INVALIDO` | Calendario: `hasta` < `desde` o más de 62 días | [calendario/parametros.ts](../apps/bff/src/calendario/parametros.ts) |
| 404 `PERIODO_NO_ENCONTRADO` | No hay período vigente, o el `periodoId` pedido no existe | [inscripcion/oferta.ts](../apps/bff/src/inscripcion/oferta.ts) |
| 404 `CURSO_NO_ENCONTRADO` | El Módulo 9 respondió 404 al POST de inscripción | [academico.adapter.ts](../apps/bff/src/modulos/academico/academico.adapter.ts) |
| 404 `CURSADA_NO_ENCONTRADA` | Detalle de una cursada en la que el alumno no está inscripto | [cursadas.service.ts](../apps/bff/src/cursadas/cursadas.service.ts) |
| 404 `NOTA_NO_ENCONTRADA` | La nota no existe o el Módulo 2 respondió 404/403 | [docente.adapter.ts](../apps/bff/src/modulos/docente/docente.adapter.ts) |
| 404 `COMPRA_NO_ENCONTRADA` | La Tienda respondió 404 (inexistente o de otro alumno) | [tienda.adapter.ts](../apps/bff/src/modulos/tienda/tienda.adapter.ts) |
| 409 `CORRELATIVIDAD_FALTANTE` | **Nuestro** chequeo previo: falta una correlativa. No llega a llamar al Módulo 9 | [inscripcion.service.ts](../apps/bff/src/inscripcion/inscripcion.service.ts) + `correlativasFaltantes` en [oferta.ts](../apps/bff/src/inscripcion/oferta.ts) |
| 409 `INSCRIPCION_RECHAZADA` | El Módulo 9 rechazó con un código genérico (`BUSINESS_RULE_VIOLATION`, `DATA_CONFLICT`) o con un 409. **Es lo habitual hoy** (ya inscripto, cerrada, etc.); el motivo va en `detail` | `aRechazoInscripcion` en [academico.mapper.ts](../apps/bff/src/modulos/academico/academico.mapper.ts) |
| 409 `YA_INSCRIPTO`, `SIN_CUPO`, `SIN_REGULARIDAD`, `FUERA_DE_FECHA` | El Módulo 9 mandó ese `code` concreto (hoy no lo hace; la tabla `MOTIVOS` queda lista) | Ídem |
| 500 `ERROR_INTERNO` | Excepción no controlada en el BFF | Logs del BFF: buscar el stack con el correlationId |

### Errores de CORE que ve el front directo

| Dónde | Status · motivo | Qué ve el alumno | Archivo |
| --- | --- | --- | --- |
| Login | 401 / 403 / 429 / sin red | Credenciales inválidas / cuenta suspendida / demasiados intentos / sin conexión | [sesion/core.ts](../apps/web/src/sesion/core.ts), [Login.tsx](../apps/web/src/paginas/Login.tsx) |
| Login | Mail sin `@uade.edu.ar` | Lo frena el front, no viaja | [sesion/mail.ts](../apps/web/src/sesion/mail.ts) |
| Carga de saldo | 422 `WALLET_TOPUP_REJECTED` | Pago rechazado, no acredita | [core/cargaSaldo.ts](../apps/web/src/core/cargaSaldo.ts) |

### Cómo traduce el front

- [api/errores.ts](../apps/web/src/api/errores.ts): `datosDe()` lanza `ErrorApi` (hubo
  respuesta) o `ErrorRed` (no hubo). `describirError()` arma el mensaje por status/`code` y
  nombra el módulo con `NOMBRE_MODULO`.
- Rechazos de inscripción: [inscripcion/rechazos.ts](../apps/web/src/inscripcion/rechazos.ts)
  (`MENSAJES` por `code`; uno desconocido muestra el `detail` o un genérico).

---

## 3. Por síntoma en pantalla

| Síntoma | Causa probable | Qué revisar |
| --- | --- | --- |
| **"No pudimos confirmar tu plan de estudios"** (oferta) | `filtradaPorPlan: false`: no se pudo saber el plan | Orden: claim `planIds` del token → ficha de Backoffice → plan activo de la carrera en el Módulo 9 (`planId()` en [inscripcion.service.ts](../apps/bff/src/inscripcion/inscripcion.service.ts)). Logs: "No se conoce la carrera del alumno". **Los claims se arman al iniciar sesión: si cambiaron la carrera o el plan, hace falta un login nuevo** |
| **"No hay materias para inscribirte"** | El plan existe pero el período no tiene cursos de esas materias | Módulo 9: `/planificacion/cursos?periodoId=` y `/asignaturas` del plan. `cursosDelPlan` en [oferta.ts](../apps/bff/src/inscripcion/oferta.ts) |
| Inscripción cerrada cuando debería estar abierta | Fechas `inscripcionDesde`/`inscripcionHasta` del período | `inscripcionAbierta` y `elegirPeriodo` en [oferta.ts](../apps/bff/src/inscripcion/oferta.ts). En local: `GET /__falso/inscripcion` |
| Botón "Inscribirme" no aparece | Solo se muestra si está abierta, no está ya inscripto en la materia y la comisión está `CON_CUPO` | [Inscripcion.tsx](../apps/web/src/paginas/Inscripcion.tsx) (condición de la acción en `Materia`) |
| Materia bloqueada con correlativas que el alumno sí tiene | Estado de la inscripción previa (`REGULAR`/`APROBADO`) o id de asignatura distinto | `CUMPLE` y `correlativasFaltantes` en [oferta.ts](../apps/bff/src/inscripcion/oferta.ts); `aInscripciones` y `aCorrelativas` en [academico.mapper.ts](../apps/bff/src/modulos/academico/academico.mapper.ts). Ojo con la caché de 1 h de correlativas |
| **Calendario con aviso de una fuente** | Una categoría (COMEDOR, EVENTO, EXAMEN) falló; el resto se muestra | `fuentes[]` en la respuesta y el log "Falló una fuente del calendario" ([calendario.service.ts](../apps/bff/src/calendario/calendario.service.ts)). **Solo es error si fallan las tres** |
| Turno de comedor duplicado | Dos reservas en el Módulo 4 (K-8, conocido) | Es dato del Módulo 4, no nuestro |
| **Detalle de cursada sin asistencia ni notas, con aviso** | El Módulo 2 falló: `asistencia`/`notas` en null y `DOCENTE` en `fuentesConError` | Log "Falló el Módulo 2" ([cursadas.service.ts](../apps/bff/src/cursadas/cursadas.service.ts)). Probar `/api/v1/teacher/students/{id}/courses/{curso}/attendance` por el Gateway |
| "Todavía no hubo clases" sin aviso | El Módulo 2 respondió bien pero sin datos (`classesRecorded: 0`) | Dato del Módulo 2, no un error |
| Historial sin nota final | El acta no está cerrada (K-7, conocido) | Dato de los módulos 2 y 9 |
| Perfil sin nombre, legajo o carrera | Backoffice falló o el token de servicio no se obtuvo | [backoffice.interno.ts](../apps/bff/src/modulos/backoffice/backoffice.interno.ts), [token-servicio.ts](../apps/bff/src/servicio/token-servicio.ts): `SERVICE_TOKEN_URL`, `SERVICE_CLIENT_ID`, `SERVICE_CLIENT_SECRET`, `BACKOFFICE_INTERNAL_URL` |
| Sede sin nombre (calendario, compras) | Falló el catálogo de sedes de Backoffice | Ídem; las pantallas siguen sin el nombre |
| **La sesión se cierra sola / vuelve al login al recargar** | Falló el refresh (cookie no viaja o se rotó dos veces) | Network: `POST /api/v1/auth/refresh`. En producción va por el nginx del front (`VITE_AUTH_PROXY=true`, [nginx.conf.template](../apps/web/nginx.conf.template), variable `CORE_URL` sin `/` final). Refresh serializado en [sesion.ts](../apps/web/src/sesion/sesion.ts) |
| 401 en bucle | El token nuevo también es rechazado por el BFF | Issuer/audience/JWKS del BFF no coinciden con CORE |
| **El contador de notificaciones no sube en vivo** | El socket no conecta | Consola: `connect_error`. `VITE_NOTIFICATIONS_URL` (namespace `/notifications`). [useNotificacionesEnVivo.ts](../apps/web/src/notificaciones/useNotificacionesEnVivo.ts). Al reconectar se pide `GET /notifications`, así que recargar las trae igual |
| Notificación en inglés | Plantillas de CORE (K-9, conocido) | El portal pone textos propios para 4 tipos en [variantes.ts](../apps/web/src/notificaciones/variantes.ts) |
| Clic en una notificación no lleva a ningún lado | `actionUrl` con un formato que no reconocemos, o falta `VITE_EVENTOS_URL`/`VITE_BIBLIOTECA_URL` | [notificaciones/destino.ts](../apps/web/src/notificaciones/destino.ts) (único lugar que conoce el formato) |
| Carga de saldo queda "pendiente" | CORE devolvió `PENDING` | Es un estado válido de CORE; el portal no resuelve cobros |
| Movimientos de saldo cortados | Paginado con `nextCursor` | [core/saldo.ts](../apps/web/src/core/saldo.ts) y [Movimientos.tsx](../apps/web/src/componentes/Movimientos.tsx). Resuelto en CORE el 08/12 (K-11) |
| Importe con decimales raros | Alguien convirtió un `Monto` a float | [core/monto.ts](../apps/web/src/core/monto.ts): los importes son string decimal |
| Pantalla en blanco al abrir el portal | Build sin `VITE_GATEWAY_URL` (tira "Falta VITE_GATEWAY_URL") | Consola del navegador; variables del servicio `web` en Railway |

---

## 4. Por módulo externo

Cada adaptador tiene la misma estructura en `apps/bff/src/modulos/<carpeta>/`:
`*.origen.ts` (schema zod de lo que llega), `*.mapper.ts` (→ modelo propio, lanza 502 si no
cierra), `*.adapter.ts` (la llamada), y su fixture en `packages/fixtures/<carpeta>/`.

| Módulo | Carpeta | Prefijo (variable) | Rutas que usamos (después del prefijo) | Alimenta | Problemas conocidos |
| --- | --- | --- | --- | --- | --- |
| 9 · Gestión Académica | [academico](../apps/bff/src/modulos/academico) | `/api/v1/academic` (`PREFIJO_ACADEMICO`) | `/planificacion/periodos`, `/planificacion/cursos`, `/planificacion/cursos/{id}/inscripciones` (POST), `/planificacion/alumnos/{id}/inscripciones`, `/planificacion/turnos-examen`, `/academica/asignaturas/{id}/correlatividades`, `/academica/carreras`, `/academica/carreras/con-ultimo-plan-activo` | Oferta, inscripción, historial, exámenes del calendario | Solo responde a rol `STUDENT` (403 a otros). Rechazos con códigos genéricos |
| 2 · Docente | [docente](../apps/bff/src/modulos/docente) | `/api/v1/teacher` (`PREFIJO_DOCENTE`) | `/students/{id}/courses/{curso}/attendance`, `/grades`, `/students/{id}/results` | Detalle de cursada y de nota | Resultados de actas vacíos (K-7) |
| 8 · Backoffice | [backoffice](../apps/bff/src/modulos/backoffice) | **No pasa por el Gateway**: `BACKOFFICE_INTERNAL_URL` + token de servicio | `/users/{id}`, `/sites` | Perfil, carrera/plan, nombres de sede y de docente | — |
| 4 · Comedor | [comedor](../apps/bff/src/modulos/comedor) | `/api/v1/dining` (`PREFIJO_COMEDOR`) | `/calendar/me` | Calendario | Turno duplicado (K-8). El 08/12 estuvo caído un rato (404 `Application not found` de Railway) |
| 6 · Eventos | [eventos](../apps/bff/src/modulos/eventos) | `/api/v1/events` (`PREFIJO_EVENTOS`) | `/eventos`, `/eventos/{id}` | Calendario | Recordatorio `EVENT_REMINDER` pendiente con CORE (K-3) |
| 5 · Tienda | [tienda](../apps/bff/src/modulos/tienda) | `/api/v1/store` (`PREFIJO_TIENDA`) | `/orders/me`, `/orders/{id}` | Compras | — |
| CORE | (front directo) | — | `/api/v1/auth/*`, `/wallets/me*`, `/api/v1/notifications`, socket `/notifications` | Login, saldo, notificaciones | Avisos en inglés (K-9) |
| 3 · Biblioteca | sin adaptador | — | — | Solo notificaciones (`LIBRARY_PENALTY_APPLIED`) | — |

Estado actualizado de cada uno: [`integraciones.md`](integraciones.md), tabla "Estado en
producción". Casos coordinados: [`pruebas-produccion.md`](pruebas-produccion.md), sección K.

---

## 5. Herramientas de diagnóstico

### URLs

| Qué | URL |
| --- | --- |
| Portal | <https://uadenet-alumnos.up.railway.app> |
| BFF | <https://uadenet-alumnos-bff.up.railway.app> |
| Gateway de CORE | <https://core-api-production-e458.up.railway.app> |
| Local | Front `:5173`, BFF `:3000`, CORE falso `:4000`, Prism `:4010` |

### Health

```bash
curl -s https://uadenet-alumnos-bff.up.railway.app/health/ready
```

```bash
curl -s https://core-api-production-e458.up.railway.app/health/ready
```

`/health/live` = el proceso responde. `/health/ready` = listo para atender.

### Logs (producción)

- Skill **`/correlation-id`** con el código para reportar: busca en los logs del servicio `bff`
  de Railway y dice si falló el BFF, el Gateway o el módulo.
- Filtro útil en Railway: `"Respuesta de error del Gateway"` (lo que respondió CORE o el
  módulo, con status y cuerpo).
- Otros mensajes para buscar: `"Falló una fuente del calendario"`, `"Falló el Módulo 2"`,
  `"No se pudieron validar las correlativas"`, `"No se pudo obtener la ficha de Backoffice"`,
  `"Token rechazado"`.
- Si el BFF no arranca: el log dice `Configuración inválida del BFF:` con la lista de
  variables faltantes ([config.ts](../apps/bff/src/config/config.ts)).

### Separar "módulo caído" de "error nuestro"

Llamar a la ruta del módulo **por el Gateway** con el token del alumno. Si el Gateway ya
responde mal, no es nuestro. Para sacar un token en producción: desde la consola del portal,
`POST /api/v1/auth/refresh` (mismo origen, la cookie viaja sola). El token queda en la página:
no copiarlo a ningún lado, y pedirlo justo antes de usarlo, porque el refresh de la propia
página lo invalida.

### Reproducir en local (CORE falso)

```bash
npm run dev
```

| Para | Comando |
| --- | --- |
| Tirar un módulo (`caido` 503, `invalido` 502, `lento` 504) | `curl -X PUT localhost:4000/__falso/fallas/dining -H 'content-type: application/json' -d '{"tipo":"caido"}'` |
| Ver / quitar fallas | `GET` / `DELETE localhost:4000/__falso/fallas/{modulo}` |
| Cerrar la inscripción | `curl -X PUT localhost:4000/__falso/inscripcion -H 'content-type: application/json' -d '{"cerrada":true}'` |
| Disparar una notificación | `curl -X POST localhost:4000/__falso/notificaciones -H 'content-type: application/json' -d '{"tipo":"EXAM_RESULT_PUBLISHED"}'` |
| Volver todo a cero | `curl -X POST localhost:4000/__falso/reset` |

Módulos: `teacher`, `dining`, `events`, `academic`, `store`, `backoffice`, `student` (el
BFF entero). Usuarios locales y casos por pantalla: [`pruebas.md`](pruebas.md). Usuario de
producción: [`pruebas-produccion.md`](pruebas-produccion.md) (la contraseña está en
`.env.pruebas`, fuera de git).

---

## 6. Recetas de arreglo rápido

Todas terminan igual: [cierre](#cierre-común-verificar-y-desplegar).

### 6.1 Un módulo cambió un campo

Síntoma: 502 `UPSTREAM_INVALID` con "Forma inesperada en `campo`".

1. Ver qué llega de verdad: `curl` por el Gateway, o el log "Respuesta de error del Gateway".
2. `apps/bff/src/modulos/<modulo>/<modulo>.origen.ts`: ajustar el schema zod (renombrar,
   volver `.optional()`/`.nullable()`).
3. `<modulo>.mapper.ts`: ajustar la traducción al modelo propio. **El modelo propio no cambia**:
   el front no se entera.
4. `packages/fixtures/<modulo>/...json`: actualizar la fixture con la forma nueva.
5. `npm test`: el `*.mapper.test.ts` tiene que pasar.

### 6.2 El Módulo 9 empezó a mandar un código de rechazo concreto

1. Agregarlo a `MOTIVOS` en [academico.mapper.ts](../apps/bff/src/modulos/academico/academico.mapper.ts).
2. Si es un motivo nuevo (no está en el enum de `ProblemaInscripcion` de `openapi.yaml`):
   agregarlo al contrato → `npm run gen` → mensaje en `MENSAJES` de
   [rechazos.ts](../apps/web/src/inscripcion/rechazos.ts).

### 6.3 Cambiar un mensaje en pantalla

| Mensaje | Archivo |
| --- | --- |
| Errores genéricos (caído, demora, inválido, sin conexión) | `describirError` en [api/errores.ts](../apps/web/src/api/errores.ts) |
| Rechazos de inscripción | `MENSAJES` en [inscripcion/rechazos.ts](../apps/web/src/inscripcion/rechazos.ts) |
| Login | `MENSAJES` en [Login.tsx](../apps/web/src/paginas/Login.tsx) |
| Textos de notificaciones | [notificaciones/variantes.ts](../apps/web/src/notificaciones/variantes.ts) |
| `detail` de correlativas ("Te falta regularizar…") | `mensajeCorrelativasFaltantes` en [oferta.ts](../apps/bff/src/inscripcion/oferta.ts) |

### 6.4 URL, prefijo o secreto mal configurado

**No se toca código: se cambia la variable en Railway.**

- Servicio `bff`: `GATEWAY_URL`, `PREFIJO_*`, `JWKS_URL`, `JWT_ISSUER`, `JWT_AUDIENCE`,
  `CORE_SIGNATURE_SECRET`, `SERVICE_*`, `BACKOFFICE_INTERNAL_URL`, `GATEWAY_TIMEOUT_MS`,
  `LOG_LEVEL`. Cambiar una variable redespliega el servicio.
- Servicio `web`: las `VITE_*` (`VITE_GATEWAY_URL`, `VITE_NOTIFICATIONS_URL`,
  `VITE_AUTH_PROXY`, `VITE_EVENTOS_URL`, `VITE_BIBLIOTECA_URL`) **se fijan al compilar**
  (son `ARG` del [Dockerfile](../apps/web/Dockerfile)): hace falta un build nuevo, no alcanza
  con reiniciar. `CORE_URL` (proxy de auth del nginx) sí se lee al arrancar.

### 6.5 Agregar un campo nuevo a una pantalla

1. [`openapi.yaml`](../openapi.yaml): agregar el campo al modelo (si depende de un módulo no
   confirmado, `x-provisional: true` y que sea opcional).
2. `npm run gen`.
3. Mapper del módulo que lo trae (y su `origen` y fixture).
4. Componente de la pantalla. Si es provisional, tolerar que venga vacío o null.
5. Si el ejemplo del contrato cambió, revisar los handlers de `apps/web/src/test/`.

### 6.6 Un bug en una función pura

La lógica de negocio está en funciones puras con tests al lado: `oferta.ts`, `historial.ts`,
`detalle.ts`, `rango.ts` (BFF) y `situacion.ts`, `agrupar.ts`, `fechas.ts` (front). Escribir
primero el caso que falla en su `*.test.ts` y después arreglar.

### Cierre común: verificar y desplegar

```bash
npm run verify
```

(`gen` → typecheck → ESLint → `redocly lint` → Vitest; es lo mismo que corre el CI.)

```bash
git add -A && git commit -m "Fix: <qué>"
```

```bash
git push origin main
```

**Railway despliega solo al pushear a `main`** (los servicios `bff` y `web`). Para confirmar
que tomó el cambio: ver el deploy nuevo en Railway, `curl` a `/health/ready` del BFF y
recargar el portal con caché limpia (los `/assets/` se cachean un año, pero el `index.html`
nuevo apunta a archivos con otro hash).

---

## 7. Reglas que no se rompen en un arreglo apurado

Es lo que el profesor puede mirar en un arreglo en vivo:

- **El id del alumno sale solo del token** (`@AlumnoActual()`). Nunca de path, query ni body.
- **Ids opacos:** no parsear, no asumir número ni UUID, no ordenar numéricamente.
- **El POST de inscripción no se reintenta solo** (ni TanStack, ni `GatewayClient`).
- **Solo el adaptador conoce la forma del módulo.** Ni el service ni el front leen campos del
  módulo externo.
- **Contrato primero:** todo cambio de API empieza en `openapi.yaml`, y los tipos generados no
  se editan a mano.
- **Errores en problem+json con `code` estable.** Nada de `throw new Error('...')` que llegue
  al front como 500.
- **`Monto` es string decimal.** No `parseFloat`.
- **El access token vive solo en memoria.** Nunca localStorage ni sessionStorage.
- **Nada de URLs en el código:** son variables de entorno.
- **El portal no persiste** inscripciones, historial, calendario ni compras. Solo se cachea
  lo de baja variación (correlativas, nombres) y ningún pedido depende de la caché.
