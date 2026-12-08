# UADEnet — Módulo 1: Portal del Estudiante

Frontend (SPA) y BFF del Portal del Estudiante de UADEnet, el sistema de gestión de campus
que construyen 10 grupos en Desarrollo de Aplicaciones II (UADE, 2° cuatrimestre 2026).

**Integrantes:** 
- Penalva, Santiago Nicolás - 1182245
- Alvarez Russo, Matias - 1127552
- Artimiak, Jonathan - 1187099 
- Pérez Márquez, Lucas - 1148703
- Martinez Blanco, Abril - 1156495
- Cóceres Antun, José Ignacio - 1131108




El portal no es dueño de datos académicos: consulta y agrega información de los demás
módulos a través del Gateway de CORE. Los 9 requisitos funcionales están implementados.

Hay dos formas de verlo andando:

- **Desplegado, contra el CORE real** y los módulos de los demás grupos: ver
  [Versión desplegada](#versión-desplegada).
- **En local, con un CORE falso**, sin depender de nadie: ver [Cómo correrlo](#cómo-correrlo).

## Cómo correrlo

En local, el portal se levanta junto con un **CORE falso** (`apps/core-falso`): hace de
Gateway, login, notificaciones y saldo, y responde como los módulos externos con datos de
prueba. Con un solo comando quedan corriendo las tres piezas: portal, BFF y CORE falso.

### Opción A: Docker (no hace falta instalar Node)

Con Docker Desktop (o OrbStack) abierto, en la carpeta del proyecto:

```bash
docker compose up --build
```

La primera vez tarda unos minutos porque descarga imágenes y compila. Para bajar todo:
`Ctrl+C` y después `docker compose down`.

### Opción B: Node 24

```bash
npm install
cp .env.example .env
npm run dev
```

En Windows (PowerShell), el segundo comando es `Copy-Item .env.example .env`.
`npm run dev` deja corriendo los tres procesos en la misma terminal; se cortan con `Ctrl+C`.

### Entrar

Abrir **http://localhost:5173** (con `localhost`, no `127.0.0.1`: la cookie de sesión y el
CORE falso dependen de ese nombre).

| Usuario | Contraseña | Para qué |
| --- | --- | --- |
| `v.moreno@uade.edu.ar` | `uade2026` | Alumna con datos en todos los módulos |
| `j.perez@uade.edu.ar` | `uade2026` | Alumno sin datos: muestra los estados vacíos |
| `suspendido@uade.edu.ar` | `uade2026` | Cuenta suspendida: el login lo rechaza |

| Servicio | URL |
| --- | --- |
| Portal | http://localhost:5173 |
| BFF (documentación de la API, Swagger UI) | http://localhost:3000/docs |
| CORE falso (Gateway) | http://localhost:4000 |

Para simular la caída de un módulo, disparar una notificación en tiempo real o probar la
carga de saldo, ver [`docs/pruebas.md`](docs/pruebas.md). Si algo no levanta, la sección
"Problemas comunes" de [`docs/instalacion.md`](docs/instalacion.md).

## Versión desplegada

El portal y el BFF están desplegados en Railway, conectados al CORE real y, por su Gateway, a
los módulos de los demás grupos.

| Servicio | URL |
| --- | --- |
| Portal | https://uadenet-alumnos.up.railway.app |
| BFF: estado | https://uadenet-alumnos-bff.up.railway.app/health/ready |
| BFF: documentación de la API (Swagger UI) | https://uadenet-alumnos-bff.up.railway.app/docs |
| Gateway de CORE | https://core-api-production-e458.up.railway.app |

Para entrar hace falta un usuario de CORE con rol `STUDENT`. Los usuarios y contraseñas los
administra CORE y no se publican en este repositorio. Un usuario con otro rol (docente,
administrativo) puede entrar, pero Gestión Académica le niega sus datos. Qué módulos
responden hoy y qué falla en cada uno: [`docs/integraciones.md`](docs/integraciones.md),
"Estado en producción".

### Por qué no se apunta un entorno local al CORE real

Ninguna URL está en el código: pasar del CORE falso al real es cambiar variables de entorno.
Pero un portal corriendo en una máquina local no puede usar el CORE real, por tres motivos
que dependen de CORE:

- El Gateway reenvía `/api/v1/student/*` a la URL del BFF que tiene registrada (la de
  Railway), no a un BFF local.
- El CORS de CORE solo acepta el origen del portal desplegado.
- La firma del Gateway (`CORE_SIGNATURE_SECRET`) y las credenciales de servicio
  (`SERVICE_CLIENT_SECRET`) son secretos que entrega CORE: no están en el repositorio.

Para probar contra el CORE real se usa el despliegue. Para tener uno propio, hay que
desplegarlo como se describe abajo y pedirle a CORE que registre la URL del BFF y el origen del
portal.

### Cómo se despliega

Dos servicios de Railway salen de este mismo repositorio, cada uno con su `Dockerfile` y
construidos desde la raíz. El CORE falso y Prism no se despliegan.

| Servicio | Dockerfile | Health check | Puerto |
| --- | --- | --- | --- |
| `bff` | `apps/bff/Dockerfile` | `/health/live` | `3000` |
| `web` | `apps/web/Dockerfile` (build de Vite servido por nginx) | `/` | `8080` |

Variables del **`bff`** (las demás, como `PREFIJO_*`, quedan como en
[`.env.example`](.env.example)):

| Variable | Valor |
| --- | --- |
| `PORT` y `BFF_PORT` | `3000` |
| `GATEWAY_URL` | `https://core-api-production-e458.up.railway.app` |
| `JWKS_URL` | `https://core-api-production-e458.up.railway.app/.well-known/jwks.json` |
| `JWT_ISSUER` | `https://core-api-production-e458.up.railway.app` (sin `/` final) |
| `JWT_AUDIENCE` | `uadenet` |
| `SERVICE_TOKEN_URL` | `https://core-api-production-e458.up.railway.app/internal/v1/service-auth/token` |
| `SERVICE_CLIENT_ID` | `student-service` |
| `BACKOFFICE_INTERNAL_URL` | `https://backend-integracion-41b2dbda.up.railway.app/internal/v1` |
| `CORE_SIGNATURE_SECRET` y `SERVICE_CLIENT_SECRET` | Los entrega CORE por privado; se cargan solo en Railway |

Variables del **`web`**. Las `VITE_*` quedan fijas al compilar: cambiarlas obliga a volver a
desplegar.

| Variable | Valor |
| --- | --- |
| `VITE_GATEWAY_URL` | `https://core-api-production-e458.up.railway.app` |
| `VITE_NOTIFICATIONS_URL` | `https://core-api-production-e458.up.railway.app/notifications` |
| `VITE_BIBLIOTECA_URL` | `https://asignia.app/uade-net` |
| `VITE_EVENTOS_URL` | `https://uadenet-eventos-web.vercel.app` |
| `VITE_AUTH_PROXY` | `true` |
| `CORE_URL` | `https://core-api-production-e458.up.railway.app` (sin `/` final) |
| `PORT` | `8080` |

Con `VITE_AUTH_PROXY=true`, el login, el refresh y el logout van al propio dominio del portal y
su nginx los reenvía a `CORE_URL`. Hace falta porque la cookie de refresh de CORE es
`SameSite=Lax`: si el navegador llamara directo a CORE, desde otro sitio, la cookie no viajaría
y la sesión se perdería al recargar. El resto de los pedidos va directo al Gateway. El porqué de
cada pieza está en [`docs/arquitectura.md`](docs/arquitectura.md).

## Stack

- **Frontend:** React con Vite y TypeScript (`apps/web`).
- **BFF:** Node.js con TypeScript y NestJS (`apps/bff`).
- **Contrato:** [`openapi.yaml`](openapi.yaml) (OpenAPI 3.0), fuente de verdad de la API entre front y BFF.
- **CORE falso:** Express y socket.io (`apps/core-falso`), solo para desarrollo y demo.

## Documentación

| Archivo | Para qué |
| --- | --- |
| [`docs/arquitectura.md`](docs/arquitectura.md) | Capas, recorrido de un pedido, seguridad, resiliencia, integraciones y stack |
| [`docs/codigo.md`](docs/codigo.md) | Mapa del código: qué hay en cada app y paquete, y las piezas de mock |
| [`docs/instalacion.md`](docs/instalacion.md) | Instalación detallada (Mac y Windows), Node vs. Docker, problemas comunes |
| [`docs/pruebas.md`](docs/pruebas.md) | Usuarios de prueba, fallas simuladas y casos preparados por pantalla |
| [`docs/requisitos.md`](docs/requisitos.md) | Los 9 requisitos funcionales |
| [`docs/pantallas.md`](docs/pantallas.md) | Pantallas y de qué endpoint sale cada una |
| [`docs/integraciones.md`](docs/integraciones.md) | Qué consume el portal de cada módulo y qué está confirmado |
| [`packages/fixtures/README.md`](packages/fixtures/README.md) | Las respuestas de ejemplo de los módulos externos |
| [`AGENTS.md`](AGENTS.md) | Reglas técnicas del repo, para personas y asistentes de IA |

## Comandos útiles

| Comando | Qué hace |
| --- | --- |
| `npm run verify` | Genera los tipos, typecheck, ESLint, valida el contrato y corre los tests (lo mismo que el CI) |
| `npm test` | Solo los tests |
| `npm run mock` | Prism en :4010: un mock del BFF armado con los ejemplos de [`openapi.yaml`](openapi.yaml) |
