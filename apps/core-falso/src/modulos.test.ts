import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearApp } from './app.js';
import { cargarConfig } from './config.js';

const DEMO = 'ba310c57-a684-4dbf-a4a4-905fcfbefa08';
const config = cargarConfig({ CORE_GATEWAY_TIMEOUT_MS: '200' });
let app: Awaited<ReturnType<typeof crearApp>>['app'];
let demo: string;
let perez: string;

const login = async (email: string) =>
  (await request(app).post('/api/v1/auth/login').send({ email, password: 'uade2026' })).body
    .accessToken as string;
const get = (ruta: string, token = demo) =>
  request(app).get(ruta).set('Authorization', `Bearer ${token}`);
const inscribir = (cursoId: string, alumnoId = DEMO) =>
  request(app)
    .post(`/api/v1/academic/planificacion/cursos/${cursoId}/inscripciones`)
    .set('Authorization', `Bearer ${demo}`)
    .send({ alumnoId });

beforeAll(async () => {
  ({ app } = await crearApp(config));
  demo = await login('v.moreno@uade.edu.ar');
  perez = await login('j.perez@uade.edu.ar');
});
beforeEach(async () => {
  await request(app).post('/__falso/reset').expect(204);
});

describe('Módulos externos desde fixtures', () => {
  it('cada prefijo responde con su fixture', async () => {
    const rutas = [
      '/api/v1/dining/calendar/me',
      '/api/v1/events/eventos',
      '/api/v1/store/orders/me',
      `/api/v1/backoffice/users/${DEMO}`,
      '/api/v1/backoffice/sites',
      '/api/v1/academic/planificacion/periodos',
      '/api/v1/academic/planificacion/turnos-examen',
      '/api/v1/academic/planificacion/cursos?periodoId=4',
      '/api/v1/academic/academica/carreras',
      '/api/v1/academic/academica/carreras/con-ultimo-plan-activo',
      '/api/v1/academic/academica/carreras/3/planes',
      '/api/v1/academic/academica/planes/12/asignaturas',
      '/api/v1/academic/academica/asignaturas/107/correlatividades',
      `/api/v1/academic/planificacion/alumnos/${DEMO}/inscripciones`,
      `/api/v1/teacher/students/${DEMO}/courses/1005/attendance`,
      `/api/v1/teacher/students/${DEMO}/courses/1006/grades`,
      `/api/v1/teacher/students/${DEMO}/results`,
    ];
    for (const ruta of rutas) {
      const res = await get(ruta);
      expect(res.status, ruta).toBe(200);
      expect(res.body, ruta).toBeTruthy();
    }
  });

  it('sin token → 401, igual que el resto del Gateway', async () => {
    const res = await request(app).get('/api/v1/dining/calendar/me');
    expect(res.status).toBe(401);
  });

  it('el alumno sin datos recibe listas vacías', async () => {
    expect((await get('/api/v1/dining/calendar/me', perez)).body).toEqual({
      items: [],
      nextCursor: null,
    });
    expect((await get('/api/v1/store/orders/me', perez)).body.items).toEqual([]);
    const eventos = (await get('/api/v1/events/eventos', perez)).body as { yaInscripto: boolean }[];
    expect(eventos.every((e) => !e.yaInscripto)).toBe(true);
  });

  it('comedor: filtra por from y to, inclusive', async () => {
    const res = await get('/api/v1/dining/calendar/me?from=2026-10-05&to=2026-10-08');
    const inicios = (res.body as { items: { startAt: string }[] }).items.map((t) => t.startAt);
    expect(inicios).toEqual(['2026-10-05T15:00:00.000Z', '2026-10-08T16:00:00.000Z']);
    expect(res.body).toHaveProperty('nextCursor', null);
    expect((await get('/api/v1/dining/calendar/me?from=5-10-2026')).status).toBe(400);
  });

  it('backoffice: sedes paginadas, filtro por estado y detalle', async () => {
    const pagina = await get('/api/v1/backoffice/sites?limit=2');
    expect(pagina.body.items).toHaveLength(2);
    const resto = await get(`/api/v1/backoffice/sites?limit=2&cursor=${pagina.body.nextCursor}`);
    expect(resto.body).toMatchObject({ nextCursor: null });
    expect(resto.body.items).toHaveLength(1);
    const activas = await get('/api/v1/backoffice/sites?status=ACTIVE');
    expect((activas.body.items as { status: string }[]).every((s) => s.status === 'ACTIVE')).toBe(
      true,
    );
    const sede = await get('/api/v1/backoffice/sites/3e9b0a12-55cc-4d77-9a01-6b2f8c4e1d90');
    expect(sede.body).toMatchObject({ name: 'Sede Monserrat' });
    expect((await get('/api/v1/backoffice/sites/no-existe')).status).toBe(404);
  });

  it('eventos: filtra por solapamiento y ordena por inicio', async () => {
    const res = await get('/api/v1/events/eventos?desde=2026-10-01&hasta=2026-10-31T23:59:59Z');
    const titulos = (res.body as { titulo: string }[]).map((e) => e.titulo);
    // El del 30/09 al 02/10 aparece en octubre; el de noviembre no
    expect(titulos).toEqual([
      'Semana de la Ingeniería',
      'Jornada de Desarrollo de Software',
      'Taller de oratoria',
    ]);
  });

  it('tienda: solo ve sus propias compras', async () => {
    const id = '93b28f67-e111-4a0d-b857-fdd015c4d3f1';
    expect((await get(`/api/v1/store/orders/${id}`)).status).toBe(200);
    expect((await get(`/api/v1/store/orders/${id}`, perez)).status).toBe(404);
  });

  it('tienda: filtra por fecha (ISO, inclusive), estado y sede', async () => {
    const ids = async (query: string) =>
      ((await get(`/api/v1/store/orders/me?${query}`)).body as { items: { id: string }[] }).items
        .length;
    expect(await ids('from=2026-09-10T13:05:00.000Z&to=2026-09-28T16:20:00.000Z')).toBe(2);
    expect(await ids('from=2026-09-28T16:20:00.001Z')).toBe(0);
    expect(await ids('status=FAILED')).toBe(1);
    expect(await ids('siteId=7b1d3f5a-9c2e-4a6b-8d0f-2e4a6c8b0d12')).toBe(1);
    expect((await get('/api/v1/store/orders/me?status=CANCELADA')).status).toBe(400);
    expect((await get('/api/v1/store/orders/me?limit=101')).status).toBe(400);
  });

  it('tienda: pagina por cursor con los mismos filtros', async () => {
    const pagina = async (query: string) =>
      (await get(`/api/v1/store/orders/me?${query}`)).body as {
        items: { id: string }[];
        nextCursor: string | null;
      };
    const primera = await pagina('status=COMPLETED&limit=1');
    expect(primera.items.map((o) => o.id)).toEqual(['93b28f67-e111-4a0d-b857-fdd015c4d3f1']);
    expect(primera.nextCursor).toBe('93b28f67-e111-4a0d-b857-fdd015c4d3f1');
    const segunda = await pagina(`status=COMPLETED&limit=1&cursor=${primera.nextCursor}`);
    expect(segunda.items.map((o) => o.id)).toEqual(['1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f']);
    expect(segunda.nextCursor).toBeNull();
    const ajeno = await get('/api/v1/store/orders/me?status=FAILED&cursor=' + primera.nextCursor);
    expect(ajeno.status).toBe(400);
  });

  it('docente: datos por alumno; un curso que no cursa es 404 y los resultados se filtran', async () => {
    const alumno = `/api/v1/teacher/students/${DEMO}`;
    expect((await get(`${alumno}/courses/1009/grades`)).status).toBe(404);
    expect((await get(`/api/v1/teacher/students/otro/courses/1005/grades`)).status).toBe(404);
    const resultados = await get(`${alumno}/results?courseId=1001`);
    expect(resultados.body).toEqual([expect.objectContaining({ grade: 8, result: 'APROBADO' })]);
    expect((await get('/api/v1/teacher/students/otro/results')).body).toEqual([]);
  });

  it('una ruta inexistente del módulo → 404 problem+json', async () => {
    const res = await get('/api/v1/dining/no-existe');
    expect(res.status).toBe(404);
    expect(res.type).toBe('application/problem+json');
  });
});

describe('Inscripción con estado en memoria', () => {
  const cupoDe = async (cursoId: string) =>
    (
      (await get('/api/v1/academic/planificacion/cursos?periodoId=4')).body as {
        id: number;
        inscriptosActivos: number;
      }[]
    ).find((c) => String(c.id) === cursoId)?.inscriptosActivos;

  it('como el Módulo 9, los cursos se filtran por período y no por plan', async () => {
    const cursos = (await get('/api/v1/academic/planificacion/cursos?periodoId=4&planId=12'))
      .body as { id: number }[];
    expect(cursos.map((c) => c.id)).toContain(1013);
  });

  it('una inscripción hecha se ve en la oferta y en el historial; el reset la borra', async () => {
    expect(await cupoDe('1009')).toBe(10);

    const res = await inscribir('1009');
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ alumnoId: DEMO, estado: 'INSCRIPTO', notaFinal: null });
    expect(res.body).not.toHaveProperty('cursoId');

    expect(await cupoDe('1009')).toBe(11);
    const historial = await get(
      `/api/v1/academic/planificacion/alumnos/${DEMO}/inscripciones?periodoId=4`,
    );
    expect(historial.body).toEqual([
      expect.objectContaining({
        id: res.body.id,
        estado: 'INSCRIPTO',
        curso: expect.objectContaining({
          id: 1009,
          asignatura: { id: 107, codigo: '3.4.074', nombre: 'Sistemas Operativos' },
          periodo: expect.objectContaining({ id: 4, anio: 2027, numero: 1 }),
        }),
      }),
    ]);

    await request(app).post('/__falso/reset').expect(204);
    expect(await cupoDe('1009')).toBe(10);
  });

  // Códigos genéricos del Módulo 9: el motivo va en `detail`
  it('dos veces la misma asignatura → 409 DATA_CONFLICT', async () => {
    await inscribir('1009').expect(201);
    const res = await inscribir('1009');
    expect(res.status).toBe(409);
    expect(JSON.parse(res.text)).toMatchObject({
      code: 'DATA_CONFLICT',
      detail: 'El alumno ya está inscripto en la asignatura',
    });
  });

  it('comisión llena → 422 BUSINESS_RULE_VIOLATION', async () => {
    const res = await inscribir('1007');
    expect(res.status).toBe(422);
    expect(JSON.parse(res.text)).toMatchObject({
      code: 'BUSINESS_RULE_VIOLATION',
      detail: 'La comisión no tiene cupo disponible',
    });
  });

  it('correlativa no cumplida → 422 BUSINESS_RULE_VIOLATION con la materia en el detalle', async () => {
    const res = await inscribir('1010');
    expect(res.status).toBe(422);
    expect(JSON.parse(res.text)).toMatchObject({
      code: 'BUSINESS_RULE_VIOLATION',
      detail: 'Falta regularizar Desarrollo de Aplicaciones I',
    });
  });

  it('curso inexistente → 404', async () => {
    const res = await inscribir('no-existe');
    expect(res.status).toBe(404);
    expect(JSON.parse(res.text).code).toBe('RESOURCE_NOT_FOUND');
  });
});

describe('Fallas simuladas', () => {
  const ponerFalla = (modulo: string, cuerpo: object) =>
    request(app).put(`/__falso/fallas/${modulo}`).send(cuerpo);

  it('caido → 503 GATEWAY_CIRCUIT_OPEN solo en ese módulo', async () => {
    await ponerFalla('dining', { tipo: 'caido' }).expect(200);
    const caido = await get('/api/v1/dining/calendar/me');
    expect(caido.status).toBe(503);
    expect(JSON.parse(caido.text).code).toBe('GATEWAY_CIRCUIT_OPEN');
    expect((await get('/api/v1/events/eventos')).status).toBe(200);

    await request(app).delete('/__falso/fallas/dining').expect(200);
    expect((await get('/api/v1/dining/calendar/me')).status).toBe(200);
  });

  it('invalido → 502 GATEWAY_UPSTREAM_FAILURE', async () => {
    await ponerFalla('academic', { tipo: 'invalido' }).expect(200);
    const res = await get('/api/v1/academic/planificacion/periodos');
    expect(res.status).toBe(502);
    expect(JSON.parse(res.text).code).toBe('GATEWAY_UPSTREAM_FAILURE');
  });

  it('lento sin demora → 504 GATEWAY_UPSTREAM_FAILURE; lento con demora menor responde', async () => {
    await ponerFalla('events', { tipo: 'lento' }).expect(200);
    const res = await get('/api/v1/events/eventos');
    expect(res.status).toBe(504);
    expect(JSON.parse(res.text).code).toBe('GATEWAY_UPSTREAM_FAILURE');

    await ponerFalla('events', { tipo: 'lento', demoraMs: 50 }).expect(200);
    expect((await get('/api/v1/events/eventos')).status).toBe(200);
  });

  it('valida el módulo y el tipo', async () => {
    expect((await ponerFalla('comedor', { tipo: 'caido' })).status).toBe(404);
    expect((await ponerFalla('dining', { tipo: 'roto' })).status).toBe(400);
    expect((await ponerFalla('dining', { tipo: 'caido', demoraMs: 10 })).status).toBe(400);
  });

  it('CORE_FALLAS las carga al arrancar y el reset vuelve a ellas', async () => {
    const otra = (await crearApp(cargarConfig({ CORE_FALLAS: 'dining:caido, events:lento:3000' })))
      .app;
    expect((await request(otra).get('/__falso/fallas')).body).toEqual({
      dining: { tipo: 'caido' },
      events: { tipo: 'lento', demoraMs: 3000 },
    });
    await request(otra).delete('/__falso/fallas/dining');
    await request(otra).post('/__falso/reset');
    expect((await request(otra).get('/__falso/fallas')).body).toHaveProperty('dining');
  });

  it('CORE_FALLAS con un módulo desconocido no arranca', async () => {
    await expect(crearApp(cargarConfig({ CORE_FALLAS: 'comedor:caido' }))).rejects.toThrow(
      'comedor',
    );
  });
});

describe('Destino real configurado', () => {
  it('con {MODULO}_SERVICE_URL reenvía por red en lugar de usar la fixture', async () => {
    const otra = (await crearApp(cargarConfig({ DINING_SERVICE_URL: 'http://localhost:1/api/v1' })))
      .app;
    const token = (
      await request(otra)
        .post('/api/v1/auth/login')
        .send({ email: 'v.moreno@uade.edu.ar', password: 'uade2026' })
    ).body.accessToken as string;
    const res = await request(otra)
      .get('/api/v1/dining/calendar/me')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(503);
  });
});

describe('Inscripción cerrada simulada', () => {
  interface PeriodoFixture {
    id: number;
    inscripcionDesde: string;
    inscripcionHasta: string;
  }
  const simular = (cerrada: unknown) => request(app).put('/__falso/inscripcion').send({ cerrada });
  // Fechas sin hora: la ventana incluye los dos días completos, en hora de Argentina
  const hoy = () => new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const abiertos = async () => {
    const periodos = (await get('/api/v1/academic/planificacion/periodos'))
      .body as PeriodoFixture[];
    return periodos
      .filter((p) => p.inscripcionDesde <= hoy() && hoy() <= p.inscripcionHasta)
      .map((p) => p.id);
  };

  it('ningún período queda con la inscripción abierta: el vigente pasa a abrir en una semana', async () => {
    expect(await abiertos()).toHaveLength(1);
    expect((await simular(true).expect(200)).body).toEqual({ cerrada: true });
    expect(await abiertos()).toEqual([]);
    const periodos = (await get('/api/v1/academic/planificacion/periodos'))
      .body as PeriodoFixture[];
    const desde = periodos.find((p) => p.id === 4)!.inscripcionDesde;
    expect(Date.parse(desde) - Date.parse(hoy())).toBeGreaterThanOrEqual(7 * 24 * 60 * 60 * 1000);
  });

  it('inscribirse → 422 BUSINESS_RULE_VIOLATION', async () => {
    await simular(true).expect(200);
    const res = await inscribir('1009');
    expect(res.status).toBe(422);
    expect(JSON.parse(res.text)).toMatchObject({
      code: 'BUSINESS_RULE_VIOLATION',
      detail: 'La inscripción del período no está abierta',
    });
  });

  it('se vuelve a abrir con cerrada: false o con reset, y se consulta con GET', async () => {
    await simular(true).expect(200);
    expect((await request(app).get('/__falso/inscripcion')).body).toEqual({ cerrada: true });
    await simular(false).expect(200);
    expect(await abiertos()).toHaveLength(1);
    await simular(true).expect(200);
    await request(app).post('/__falso/reset').expect(204);
    expect((await request(app).get('/__falso/inscripcion')).body).toEqual({ cerrada: false });
  });

  it('cerrada tiene que ser booleano', async () => {
    expect((await simular('si')).status).toBe(400);
  });
});
