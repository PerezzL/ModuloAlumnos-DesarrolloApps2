# Pruebas en producción

Documento interno (no va en la entrega). Lista de casos para probar el portal desplegado
contra el CORE real y los demás módulos. Sirve para dos cosas:

- **Prueba manual:** recorrer la tabla de cada sección y anotar el resultado.
- **Corrida con un agente:** pedirle "corré las pruebas de `docs/pruebas-produccion.md`".
  El agente sigue "Cómo la corre un agente", completa la columna **Último** y agrega una
  fila en "Registro de corridas".

Las pruebas locales (CORE falso, fallas simuladas) están en [`pruebas.md`](pruebas.md). Para
leer un error a partir de su "Código para reportar", ver la skill `correlation-id`.

## Datos

| Dato | Valor |
| --- | --- |
| Portal | <https://uadenet-alumnos.up.railway.app> |
| BFF | <https://uadenet-alumnos-bff.up.railway.app> (`/health/live`, `/health/ready`) |
| Gateway de CORE | <https://core-api-production-e458.up.railway.app> (`/health/ready`) |
| API de Eventos (directo, solo para diagnóstico) | <https://uadenet-eventos-api.vercel.app> (`/health`) |
| Portal de Eventos | <https://uadenet-eventos-web.vercel.app> |
| Portal de Biblioteca | <https://asignia.app/uade-net> |
| Railway | Proyecto `uadenet-alumnos`, servicio `bff` (ids en la skill `correlation-id`) |

### Usuarios

| Usuario | Rol | Para qué |
| --- | --- | --- |
| `test.estudiante@uade.edu.ar` (id `…0102`) | STUDENT | **El de todas las pruebas.** Inscripto en Programación I (curso 11) y desde el 08/12 en Base de Datos II (curso 16), con compras, movimientos de saldo, turnos de comedor y notificaciones. Carrera Ingeniería en Informática (`careerIds: ["1"]`) y plan `2` desde el 05/12 |
| `test.admin@uade.edu.ar` (id `…0101`) | ADMIN | **No sirve** para probar el portal: el Módulo 9 le responde 403 a todo y no tiene datos de alumno |

La contraseña del alumno está en `.env.pruebas` en la raíz del repo (`PRUEBAS_ALUMNO_PASSWORD`).
Ese archivo no se sube a git; si no lo tenés, pedíselo a quien lo armó.

## Cómo la corre un agente

1. **Sesión:** el agente no escribe contraseñas en producción. Abre el portal en el panel del
   navegador y le pide a la persona que inicie sesión con el usuario alumno. Si la sesión
   que encuentra es de otro usuario, la cierra y vuelve a pedirla.
2. **Pantallas:** navega cada ruta de las tablas y lee el texto de la pantalla.
3. **Gateway directo:** para separar "módulo caído" de "error nuestro", consigue un access
   token con `POST /api/v1/auth/refresh` desde la consola de la página (mismo origen, la
   cookie viaja sola) y llama a las rutas de cada módulo por el Gateway. El token queda en
   la página: no se copia al chat ni a archivos. Pedirlo justo antes de usarlo: cuando la
   página hace su propio refresh (al navegar o recargar), CORE invalida el token anterior y
   responde 401 `Invalid or expired token`.
   Los claims `careerIds` y `planIds` se arman al iniciar sesión: si un módulo cambia la
   carrera o el plan, hace falta un login nuevo.
4. **Logs:** trae los logs del `bff` en Railway (filtro `"Respuesta de error del Gateway"`)
   del rango de la corrida y anota los `correlationId` de cada falla.
5. **Escrituras:** solo las que dice cada caso (carga de saldo de $1.000 simulada,
   inscripción rechazada). Nunca una inscripción exitosa sin acordarla antes: el portal no
   tiene baja.
6. **Resultado:** actualiza **Último** (✅, ❌ o ⚠️, con fecha y una línea de motivo) y agrega
   una fila al registro. Si algo nuevo falla por otro módulo, deja listo el mensaje para ese
   grupo con ruta, código y correlationIds, sin mandarlo.

Referencias de la columna **Quién**: `Agente` lo puede hacer solo, una vez iniciada la sesión;
`Persona` necesita un clic o una decisión humana; `Coordinar` necesita que otro grupo haga algo.

## A. Infraestructura

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| A-1 | Portal arriba | `GET /` | 200 | Agente | ✅ 04/12 |
| A-2 | BFF arriba | `/health/live` y `/health/ready` | 200 `{"status":"ok"}` | Agente | ✅ 04/12 |
| A-3 | CORE arriba | `/health/ready` y `/.well-known/jwks.json` | 200, `database: up` | Agente | ✅ 04/12 |
| A-4 | Front apunta a producción | Buscar URLs en el bundle `assets/index-*.js` | Gateway, socket, Eventos y Biblioteca de producción; ningún `localhost` propio | Agente | ✅ 04/12 |
| A-5 | Deploy al día | `list-deployments` del `bff` y del `web` contra `git log main` | Último merge de `main` desplegado | Agente | ✅ 04/12 (PR #37) |

## B. Sesión

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| B-1 | Login | Entrar con el alumno | Home con "Hola, Test" | Persona | ✅ 04/12 |
| B-2 | Dominio inválido | Email que no sea `@uade.edu.ar` | El front lo rechaza sin llamar a CORE | Persona | Sin probar |
| B-3 | Contraseña incorrecta | Contraseña cualquiera | Mensaje de credenciales inválidas | Persona | Sin probar |
| B-4 | Refresh al recargar | Recargar cualquier pantalla | Sigue logueado (refresh por el nginx del front) | Agente | ✅ 04/12 |
| B-5 | Refresh por vencimiento | Dejar el portal abierto más de 15 min y navegar | Sigue logueado, sin errores | Agente | Sin probar |
| B-6 | Cerrar sesión | Botón "Cerrar Sesión" | Vuelve al login; recargar no reabre la sesión | Agente | ✅ 04/12 |

## C. Home

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| C-1 | Saldo | `/` | Saldo de la wallet de CORE | Agente | ✅ 04/12 |
| C-2 | No leídas | `/` | Contador de CORE (`unread-count`) | Agente | ✅ 04/12 |
| C-3 | Período de inscripción | `/` | Banner "La inscripción del 1° cuatrimestre 2027 está abierta" | Agente | ✅ 04/12 |
| C-4 | Próximo evento o examen | `/` | Próximo examen o evento inscripto | Agente | ⚠️ 04/12: muestra el turno de examen; eventos fallaban (K-5, resuelto 08/12). Falta volver a mirar la pantalla |

## D. Perfil

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| D-1 | Datos personales | `/perfil` | Nombre, apellido, mail y legajo (Backoffice) | Agente | ✅ 04/12 |
| D-2 | Carrera | `/perfil` | Ingeniería en Informática | Agente | ✅ 05/12 |

## E. Calendario

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| E-1 | Comedor | `/calendario`, diciembre | Turnos con hora y sede | Agente | ⚠️ 08/12: vuelve a andar (K-10 resuelto): 3 turnos de 12:00 a 12:45 en Sede Belgrano, fuente `OK`. El turno del 4/12 sigue duplicado (K-8) |
| E-2 | Exámenes | `/calendario` | "Turno Diciembre 2026", del 7 al 19/12 | Agente | ✅ 04/12 |
| E-3 | Eventos | `/calendario` | "Workshop de Diseño" (3/12), en el que está inscripto | Coordinar | ✅ 08/12: aparece el 3/12 a las 10:20, en Auditorio B — Sede Costa |
| E-4 | Falla parcial | Con alguna categoría caída | 200 con aviso "Parte del calendario no cargó" y el resto visible | Agente | ✅ 04/12 |

## F. Cursadas

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| F-1 | Cursando ahora | `/mis-cursos` | Base de Datos II y Programación I · 1° cuatrimestre 2027 · Inscripto | Agente | ✅ 08/12 |
| F-2 | Historial terminado | `/mis-cursos` | Materias con nota final | Coordinar | Sin datos (K-7) |
| F-3 | Detalle de cursada | `/alumnos/cursos/11` y `/alumnos/cursos/16` | Comisión, período y situación | Agente | ✅ 08/12 (curso 16: CUR-115, Inscripto, sin clases ni notas) |
| F-4 | Asistencia y notas | `/alumnos/cursos/11` | Porcentaje, condición y exámenes | Coordinar | ✅ 08/12: 17 clases (14 presentes, 1 justificada con su nota, 2 ausentes), 88,2 % sobre mínimo 75 %, "Tu asistencia está al día"; Primer parcial 8 Aprobado y Segundo parcial Pendiente |
| F-5 | Detalle de nota | `/cursadas/11/notas/{examId}` | Nota, instancia y docente | Coordinar | ✅ 08/12: `/cursadas/11/notas/1` muestra nota 8, Aprobado, Parcial, 8/12/2026 y docente "Test Docente". Un `examId` inexistente da 404 `NOTA_NO_ENCONTRADA` (07/12) |

## G. Inscripción

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| G-1 | Oferta | `/academico` | 1° cuatrimestre 2027: Programación I (CUR-281) y Base de Datos II (CUR-115) "Inscripto"; Programación II (CUR-282) y Bases de Datos (CUR-284) "Bloqueada" por correlativa, con horario, aula, sede y cupo | Agente | ✅ 08/12: la sede ya sale "Sede Monserrat" (sin duplicar) |
| G-2 | Rechazo | `POST /api/v1/student/inscripciones` por el Gateway con `{"cursoId":"11"}` | 409 `INSCRIPCION_RECHAZADA`, "El alumno ya se encuentra inscripto en el curso". No crea nada | Agente | ✅ 04/12 |
| G-3 | Inscripción exitosa | Desde la oferta, en una comisión acordada con el Módulo 9 | 201 y la materia aparece en "Cursando ahora" | Coordinar | ✅ 08/12: Base de Datos II, CUR-115 (curso 16), comisión que abrió el Módulo 9. "Inscripción registrada.", cupo 0/45 → 1/45 y aparece en Mis cursos. El BFF tardó 4,5 s; en pantalla, unos 10 s de "Enviando la inscripción…". Para deshacerla, la tiene que borrar el Módulo 9 |
| G-4 | Rechazo por correlativa o cupo | `POST` con el curso 12 (CUR-282) o 14 (CUR-284), bloqueados | 409 con el motivo; no crea nada | Agente | ✅ 08/12: 409 `CORRELATIVIDAD_FALTANTE` del BFF ("Te falta regularizar Programación I / II"), sin llamar al Módulo 9. El rechazo por cupo lleno sigue sin probar: no hay comisión llena |

## H. Compras

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| H-1 | Listado | `/compras` | 3 compras, la más reciente primero, con sede | Agente | ✅ 04/12 |
| H-2 | Detalle | Abrir la del 2/12 9:23 p. m. | Pack lapiceras x5 + Fichas de estudio x100, total $3.600 | Agente | ✅ 04/12 |
| H-3 | Filtro por sede | Elegir cada sede | Filtra sin errores | Agente | ✅ 03/12 |
| H-4 | Filtro por estado y fecha | Combinar filtros | Filtra sin errores | Agente | Sin probar |

## I. Cuenta corriente

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| I-1 | Movimientos | `/cuenta-corriente` | Cargas, comedor y reintegros con su signo | Agente | ✅ 08/12: los de comedor aparecen al paginar ("Reserva de comedor", "Compra en el comedor") |
| I-2 | Carga aprobada | $1.000, "Tarjeta de prueba / Se aprueba" | "Carga aprobada" y el saldo sube $1.000 | Agente | ✅ 04/12 ($56.000 → $57.000) |
| I-3 | Carga rechazada | $1.000, "Se rechaza" | "Carga rechazada… No se te cobró nada"; el saldo no cambia | Agente | ✅ 04/12 |
| I-4 | Carga pendiente | $1.000, "Pago diferido / Queda pendiente" | Mensaje de pendiente y movimiento `PENDING` | Agente | Sin probar |
| I-5 | Paginado | `/cuenta-corriente`, "Ver más movimientos" hasta el final | Todos los movimientos, sin repetidos; el botón desaparece en la última página | Agente | ✅ 08/12: 60 movimientos en 6 páginas de 10, mismo orden que con `limit=100`. Cursor inválido: 400 `WALLET_QUERY_INVALID` |

## J. Notificaciones (las que ya existen)

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| J-1 | Listado | `/notificaciones` | Avisos de CORE con leída / no leída | Agente | ✅ 04/12 |
| J-2 | Sanción de biblioteca | Clic en "Library penalty applied" | Aviso "Vas a salir al portal de Biblioteca"; abre `asignia.app/uade-net/prestamos/{loanId}` en otra pestaña | Persona | ✅ 04/12 (la pestaña la abre un clic humano) |
| J-3 | Evento reprogramado o cancelado | Clic en el aviso | Abre `uadenet-eventos-web.vercel.app/eventos/{id}` | Persona | ⚠️ 04/12: destino responde 200, falta el clic |
| J-4 | Falta al comedor | Clic en el aviso | Se marca leída y no navega (a propósito) | Agente | Sin probar |
| J-5 | Marcar leída / todas | Botón "Marcar todas como leídas" | Contador en 0 | Agente | Sin probar |
| J-6 | Socket conectado | Pedidos a `socket.io` desde la página | Conecta (polling o websocket) | Agente | ✅ 04/12 |

## K. Coordinadas con otros grupos

Son las que no se pueden cerrar sin que otro módulo haga algo. Antes de la entrega.

| Id | Qué | Con quién | Qué tiene que pasar | Cómo se verifica | Estado |
| --- | --- | --- | --- | --- | --- |
| K-1 | Asistencia y notas | Módulo 2 | Arreglar sus credenciales de servicio contra CORE y cargar asistencia y notas a `test.estudiante` en el curso 11 | F-4 y F-5 | ✅ 08/12: credenciales arregladas y datos cargados en el curso 11 |
| K-2 | Aviso de nota publicada | Módulo 2 + CORE | Publicar una nota para el alumno en el curso 11 | Llega `EXAM_RESULT_PUBLISHED`; el clic lleva a `/cursadas/11/notas/{examId}` | ✅ 08/12: llegó `EXAM_RESULT_PUBLISHED` con `actionUrl` `/cursadas/11/notas/1`; el clic abre el detalle y baja el contador. No se vio en vivo (llegó antes de abrir el portal): eso queda en K-4 |
| K-3 | Recordatorio de evento | Módulo 6 + CORE | Disparar `evento.recordatorio.v1` para un evento del alumno; CORE tiene que usar `data.url` | Llega `EVENT_REMINDER` con link a Eventos | Pendiente con CORE |
| K-4 | Notificación en tiempo real | Cualquier grupo | Generar un aviso (reprogramar evento, sanción) con el portal abierto | El contador sube sin recargar | Sin coordinar |
| K-5 | Eventos por el Gateway | CORE | Corregir la URL de `events` en el Gateway (`https://uadenet-eventos-api.vercel.app`) | E-3 y C-4 | ✅ Resuelto 08/12. El 07/12 el Gateway apuntaba al front (`uadenet-eventos-web`) y daba 404 HTML |
| K-6 | Carrera y plan del alumno | Backoffice (o CORE) | Asignarle a `test.estudiante` Ingeniería en Informática con su plan activo | D-2 y G-1; después G-3 y G-4 | ✅ Resuelto 05/12 (carrera 1, plan 2) |
| K-7 | Historial con nota final | Módulos 2 y 9 | Cerrar el acta de una cursada del alumno | F-2 | Sin coordinar |
| K-8 | Turno duplicado | Módulo 4 | Revisar las dos reservas `ATTENDED` del 4/12 | E-1 sin duplicado | Para avisar |
| K-9 | Avisos en inglés | CORE | Traducir las plantillas de `DINING_NO_SHOW`, `LIBRARY_PENALTY_APPLIED`, `EXAM_RESULT_PUBLISHED` y `EVENT_REMINDER`, con fechas en hora local y nombre de materia | J-1 | Para avisar. Mientras tanto, el portal muestra textos propios en español para esos cuatro tipos (sin el detalle que trae CORE) |
| K-10 | Comedor por el Gateway | CORE / Módulo 4 | `GET /api/v1/dining/calendar/me` vuelve a responder: hoy el Gateway da 404 `Application not found` (respuesta de Railway para un dominio sin servicio). Andaba el 04/12 | E-1 | ✅ Resuelto 08/12: el Módulo 4 levantó de nuevo el servicio |
| K-11 | Paginado de movimientos | CORE | Que `/wallets/me/transactions` devuelva `nextCursor` cuando quedan más | I-1 e I-5 | ✅ Resuelto 08/12 |

## Registro de corridas

| Fecha | Quién | Usuario | Resumen | correlationIds de fallas |
| --- | --- | --- | --- | --- |
| 04/12/2026 | Agente | `test.estudiante` | CORE, Backoffice, Tienda, Comedor y Módulo 9 funcionan; saldo e inscripción rechazada OK. Fallan Eventos (Gateway) y Docente (credenciales). Sin plan: oferta vacía | Eventos: `5dc317cf-96f1-476f-828e-199c7eb8c668`, `d659713e-cbd9-4665-ab51-e00e96dbe38c`, `2e161c7c-27d5-4e22-8781-915b71d928e3`, `0da4605c-0e52-40db-8c56-65f5a0063e1c` · Docente: `c1d0412d-b50d-4863-a805-c66ef03b7795`, `a7ac33e8-612b-4fe3-a503-fff269e3ed97`, `6cc85670-ace8-4c82-91ac-ae22676ed34c` |
| 05/12/2026 | Agente | `test.estudiante` | Backoffice le asignó carrera y plan: el perfil muestra Ingeniería en Informática y la oferta lista las 3 materias del plan con correlatividades (D-2, G-1). Sigue sin comisión libre para G-3. Eventos y Docente siguen fallando igual | Eventos: `3303aefe-a1ce-4913-8839-287b86fc88c4` · Docente: `e874849b-9396-43d9-bed7-2faa59e39c53` |
| 07/12/2026 | Agente | `test.estudiante` | Solo Módulo 2: grades, attendance y results responden 200 por el Gateway (credenciales arregladas). El detalle de cursada sale con `fuentesConError` vacío, pero sin clases ni exámenes cargados. Nota inexistente: 404 `NOTA_NO_ENCONTRADA`; curso no inscripto: 404 `STUDENT_NOT_ENROLLED` del Módulo 2 | Ninguna. OK: `6de60aa1-dd72-4d05-bb66-ebc6cdbb94c6`, `d3e18677-739e-4824-bd0f-04ed424ea2ef`, `3c00d9e6-a43c-4fd7-9b9b-3a115161a4a3` |
| 08/12/2026 | Agente | `test.estudiante` | El Módulo 9 abrió Base de Datos II (CUR-115, curso 16). Inscripción exitosa desde la oferta (G-3) y visible en Mis cursos y en el detalle. Rechazos: correlativa en cursos 12 y 14 (409 `CORRELATIVIDAD_FALTANTE`, G-4) y "ya inscripto" en el 11 (409 `INSCRIPCION_RECHAZADA`, G-2). Sede sin duplicar (G-1) | Ninguna. Rechazos: `b6ea7c2a-a228-49fa-9516-e57a675a3f8a`, `e080c4dd-85f7-4a6d-a8fb-91e5be7b08f8`, `10ce1402-1973-4051-883a-2306710aa109` |
| 08/12/2026 | Agente | `test.estudiante` | Eventos por el Gateway: 200 y el calendario muestra "Workshop de Diseño" (E-3, K-5). Falla Comedor: el Gateway responde 404 `Application not found` y el calendario lo informa en `fuentes` como `UPSTREAM_INVALID` (E-1, K-10) | Comedor: `fb0f911d-4ca9-461d-99c0-31a006e5fbfb` (Gateway), `877ff08f-ab01-4604-87dc-a761ea147c62` (calendario) · Eventos OK: `22c1fb6e-5a47-46f9-99f9-1644d96870b2`, `06a1baf0-81b7-41eb-819d-04d24b249024` |
| 08/12/2026 | Agente | `test.estudiante` | Después de los arreglos: Comedor responde 200 por el Gateway y el calendario muestra sus 3 turnos con sede (E-1, K-10); el del 4/12 sigue duplicado (K-8). CORE pagina los movimientos: 60 en 6 páginas, sin repetidos, y la pantalla los muestra todos con "Ver más movimientos", incluidos los de comedor (I-1, I-5, K-11) | Ninguna |
| 08/12/2026 | Agente | `test.estudiante` | Solo Módulo 2, después de que avisaron que cargaron datos: attendance y grades del curso 11 siguen con `classesRecorded: 0` y `exams: []`; results vacío; también vacío el curso 16 (Base de Datos II, inscripción nueva). Sin avisos `EXAM_RESULT_PUBLISHED`. La pantalla sigue en "Todavía no hubo clases" | Sin error, sin datos: `7b9347dc-c1ed-42b9-a9fd-c02c652265d8` (attendance), `7d26bb80-3a4c-42af-886f-2470c30c53c2` (grades), `a64889e8-731d-40f9-b971-b20490ea8dff` (detalle BFF) |
| 08/12/2026 (noche) | Agente | `test.estudiante` | Módulo 2 con datos: asistencia (17 clases, 88,24 %, REGULAR) y notas (parcial 1 con 8, parcial 2 pendiente) en el curso 11, bien en la pantalla. El aviso `EXAM_RESULT_PUBLISHED` lleva al detalle de la nota con el docente de Backoffice. Resultados de actas siguen vacíos (K-7) | Ninguna. OK: `5d88cfd2-7a27-4648-854d-52b2c565c738` (attendance), `b37dbe56-8e89-4637-bdac-4bcef77a078f` (grades) |
