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
| `test.estudiante@uade.edu.ar` (id `…0102`) | STUDENT | **El de todas las pruebas.** Inscripto en Programación I (curso 11), con compras, movimientos de saldo, turnos de comedor y notificaciones. Carrera Ingeniería en Informática (`careerIds: ["1"]`) y plan `2` desde el 05/12 |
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
| C-4 | Próximo evento o examen | `/` | Próximo examen o evento inscripto | Agente | ⚠️ 04/12: muestra el turno de examen; eventos fallan (K-5) |

## D. Perfil

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| D-1 | Datos personales | `/perfil` | Nombre, apellido, mail y legajo (Backoffice) | Agente | ✅ 04/12 |
| D-2 | Carrera | `/perfil` | Ingeniería en Informática | Agente | ✅ 05/12 |

## E. Calendario

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| E-1 | Comedor | `/calendario`, diciembre | Turnos con hora y sede | Agente | ⚠️ 04/12: el turno del 4/12 sale duplicado (dato del Módulo 4) |
| E-2 | Exámenes | `/calendario` | "Turno Diciembre 2026", del 7 al 19/12 | Agente | ✅ 04/12 |
| E-3 | Eventos | `/calendario` | "Workshop de Diseño" (3/12), en el que está inscripto | Coordinar | ❌ 04/12: Gateway 502 / 503 circuito abierto (K-5) |
| E-4 | Falla parcial | Con alguna categoría caída | 200 con aviso "Parte del calendario no cargó" y el resto visible | Agente | ✅ 04/12 |

## F. Cursadas

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| F-1 | Cursando ahora | `/mis-cursos` | Programación I · 1° cuatrimestre 2027 · Inscripto | Agente | ✅ 04/12 |
| F-2 | Historial terminado | `/mis-cursos` | Materias con nota final | Coordinar | Sin datos (K-7) |
| F-3 | Detalle de cursada | `/alumnos/cursos/11` | Comisión, período y situación | Agente | ✅ 04/12 |
| F-4 | Asistencia y notas | `/alumnos/cursos/11` | Porcentaje, condición y exámenes | Coordinar | ❌ 04/12: Módulo 2 responde 502 "CORE rechazó las credenciales de servicio" (K-1) |
| F-5 | Detalle de nota | `/cursadas/11/notas/{examId}` | Nota, instancia y docente | Coordinar | Bloqueado por F-4 |

## G. Inscripción

| Id | Qué | Cómo | Esperado | Quién | Último |
| --- | --- | --- | --- | --- | --- |
| G-1 | Oferta | `/academico` | 1° cuatrimestre 2027: Programación I (CUR-281) "Inscripto"; Programación II (CUR-282) y Bases de Datos (CUR-284) "Bloqueada" por correlativa, con horario, aula, sede y cupo | Agente | ⚠️ 05/12: datos correctos, pero la sede sale "Sede Sede Pilar" (el front antepone "Sede" y el Módulo 9 ya lo trae en `sedeNombre`) |
| G-2 | Rechazo | `POST /api/v1/student/inscripciones` por el Gateway con `{"cursoId":"11"}` | 409 `INSCRIPCION_RECHAZADA`, "El alumno ya se encuentra inscripto en el curso". No crea nada | Agente | ✅ 04/12 |
| G-3 | Inscripción exitosa | Desde la oferta, en una comisión acordada con el Módulo 9 | 201 y la materia aparece en "Cursando ahora" | Coordinar | Sin probar: el plan no tiene ninguna comisión libre (las otras dos están bloqueadas). Hace falta que el Módulo 9 abra una y la pueda borrar después |
| G-4 | Rechazo por correlativa o cupo | `POST` con el curso de CUR-282 o CUR-284 (bloqueadas) | 409 con el motivo del Módulo 9; no crea nada | Coordinar | Sin probar: el BFF no bloquea, manda el pedido directo al Módulo 9. Confirmar antes con ellos que lo rechazan, porque si no, la inscripción queda creada |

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
| I-1 | Movimientos | `/cuenta-corriente` | Cargas, comedor y reintegros con su signo | Agente | ✅ 04/12 |
| I-2 | Carga aprobada | $1.000, "Tarjeta de prueba / Se aprueba" | "Carga aprobada" y el saldo sube $1.000 | Agente | ✅ 04/12 ($56.000 → $57.000) |
| I-3 | Carga rechazada | $1.000, "Se rechaza" | "Carga rechazada… No se te cobró nada"; el saldo no cambia | Agente | ✅ 04/12 |
| I-4 | Carga pendiente | $1.000, "Pago diferido / Queda pendiente" | Mensaje de pendiente y movimiento `PENDING` | Agente | Sin probar |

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
| K-1 | Asistencia y notas | Módulo 2 | Arreglar sus credenciales de servicio contra CORE y cargar asistencia y notas a `test.estudiante` en el curso 11 | F-4 y F-5 | ❌ Mensaje listo (04/12) |
| K-2 | Aviso de nota publicada | Módulo 2 + CORE | Publicar una nota para el alumno en el curso 11 | Llega `EXAM_RESULT_PUBLISHED`; el clic lleva a `/cursadas/11/notas/{examId}` | Bloqueado por K-1 |
| K-3 | Recordatorio de evento | Módulo 6 + CORE | Disparar `evento.recordatorio.v1` para un evento del alumno; CORE tiene que usar `data.url` | Llega `EVENT_REMINDER` con link a Eventos | Pendiente con CORE |
| K-4 | Notificación en tiempo real | Cualquier grupo | Generar un aviso (reprogramar evento, sanción) con el portal abierto | El contador sube sin recargar | Sin coordinar |
| K-5 | Eventos por el Gateway | CORE | Corregir la URL de `events` en el Gateway (`https://uadenet-eventos-api.vercel.app`) | E-3 y C-4 | ❌ Mensaje listo (04/12) |
| K-6 | Carrera y plan del alumno | Backoffice (o CORE) | Asignarle a `test.estudiante` Ingeniería en Informática con su plan activo | D-2 y G-1; después G-3 y G-4 | ✅ Resuelto 05/12 (carrera 1, plan 2) |
| K-7 | Historial con nota final | Módulos 2 y 9 | Cerrar el acta de una cursada del alumno | F-2 | Sin coordinar |
| K-8 | Turno duplicado | Módulo 4 | Revisar las dos reservas `ATTENDED` del 4/12 | E-1 sin duplicado | Para avisar |
| K-9 | Avisos en inglés | CORE | Traducir título y texto de `DINING_NO_SHOW` y `LIBRARY_PENALTY_APPLIED` | J-1 | Para avisar |

## Registro de corridas

| Fecha | Quién | Usuario | Resumen | correlationIds de fallas |
| --- | --- | --- | --- | --- |
| 04/12/2026 | Agente | `test.estudiante` | CORE, Backoffice, Tienda, Comedor y Módulo 9 funcionan; saldo e inscripción rechazada OK. Fallan Eventos (Gateway) y Docente (credenciales). Sin plan: oferta vacía | Eventos: `5dc317cf-96f1-476f-828e-199c7eb8c668`, `d659713e-cbd9-4665-ab51-e00e96dbe38c`, `2e161c7c-27d5-4e22-8781-915b71d928e3`, `0da4605c-0e52-40db-8c56-65f5a0063e1c` · Docente: `c1d0412d-b50d-4863-a805-c66ef03b7795`, `a7ac33e8-612b-4fe3-a503-fff269e3ed97`, `6cc85670-ace8-4c82-91ac-ae22676ed34c` |
| 05/12/2026 | Agente | `test.estudiante` | Backoffice le asignó carrera y plan: el perfil muestra Ingeniería en Informática y la oferta lista las 3 materias del plan con correlatividades (D-2, G-1). Sigue sin comisión libre para G-3. Eventos y Docente siguen fallando igual | Eventos: `3303aefe-a1ce-4913-8839-287b86fc88c4` · Docente: `e874849b-9396-43d9-bed7-2faa59e39c53` |
