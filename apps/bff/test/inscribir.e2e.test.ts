import { Contrato } from '@uadenet/contrato';
import { http, HttpResponse } from 'msw';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { academicoConFixtures, RUTAS_ACADEMICO } from './academico-gateway';
import { ALUMNO, cuerpo, prepararE2E } from './app-e2e';
import { fixture } from './fixtures';

const contrato = new Contrato();
const creada = fixture<object>('academic/inscripcion-creada.provisional.json');
const rechazos = fixture<Record<string, { status: number; detail: string }>>(
  'academic/inscripcion-rechazos.provisional.json',
);

describe('POST /inscripciones', () => {
  const e2e = prepararE2E();
  // Con la inscripción del período 4 abierta. Solo se congela la fecha
  beforeAll(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-04T15:00:00Z'));
  });
  afterAll(() => vi.useRealTimers());
  // Períodos, cursos, correlatividades e inscripciones del Módulo 9 para validar correlativas
  beforeEach(() => e2e.server.use(...academicoConFixtures()));

  it('409 CORRELATIVIDAD_FALTANTE sin llamar al POST del Módulo 9 si falta una correlativa', async () => {
    let llamadas = 0;
    e2e.server.use(
      http.post(RUTAS_ACADEMICO.INSCRIBIR, () => {
        llamadas++;
        return HttpResponse.json(creada, { status: 201 });
      }),
    );
    // Curso 1010: la asignatura 108 pide regularizar la 106, que el alumno está cursando
    const res = await e2e.post('/inscripciones', { cursoId: '1010' });
    expect(res.status).toBe(409);
    expect(res.type).toBe('application/problem+json');
    expect(cuerpo(res)).toMatchObject({
      code: 'CORRELATIVIDAD_FALTANTE',
      detail: 'Te falta regularizar Desarrollo de Aplicaciones I.',
      correlativasFaltantes: [
        { asignaturaId: '106', nombre: 'Desarrollo de Aplicaciones I', tipo: 'REGULAR' },
      ],
    });
    expect(contrato.validar('post', '/inscripciones', 409, cuerpo(res)).errores).toEqual([]);
    expect(llamadas).toBe(0);
  });

  it('con las correlativas cumplidas, comanda la inscripción', async () => {
    let llamadas = 0;
    e2e.server.use(
      http.post(RUTAS_ACADEMICO.INSCRIBIR, () => {
        llamadas++;
        return HttpResponse.json(creada, { status: 201 });
      }),
    );
    // Curso 1009: la asignatura 107 pide la 104 regular y la 102 aprobada; el alumno las tiene
    const res = await e2e.post('/inscripciones', { cursoId: '1009' });
    expect(res.status).toBe(201);
    expect(llamadas).toBe(1);
  });

  it('un curso que no es del período vigente lo decide el Módulo 9', async () => {
    let llamadas = 0;
    e2e.server.use(
      http.post(RUTAS_ACADEMICO.INSCRIBIR, () => {
        llamadas++;
        return HttpResponse.json(creada, { status: 201 });
      }),
    );
    const res = await e2e.post('/inscripciones', { cursoId: '1001' });
    expect(res.status).toBe(201);
    expect(llamadas).toBe(1);
  });

  it.each([
    ['los períodos', RUTAS_ACADEMICO.PERIODOS],
    ['los cursos', RUTAS_ACADEMICO.CURSOS],
    ['las inscripciones del alumno', RUTAS_ACADEMICO.INSCRIPCIONES],
    // Curso 1011 (asignatura 109): ningún otro test la cachea, así que su pedido sí sale
    ['las correlatividades', RUTAS_ACADEMICO.CORRELATIVIDADES, '1011'],
  ])('si fallan %s, no bloquea: decide el Módulo 9', async (_caso, ruta, cursoId = '1010') => {
    let llamadas = 0;
    e2e.server.use(
      http.get(ruta, () => new HttpResponse(null, { status: 503 })),
      http.post(RUTAS_ACADEMICO.INSCRIBIR, () => {
        llamadas++;
        return HttpResponse.json(creada, { status: 201 });
      }),
    );
    const res = await e2e.post('/inscripciones', { cursoId });
    expect(res.status).toBe(201);
    expect(llamadas).toBe(1);
  });

  it('comanda la inscripción con el alumno del token y responde 201 según el contrato', async () => {
    let pedido: { cursoId?: unknown; body?: unknown; auth?: string | null } = {};
    e2e.server.use(
      http.post(RUTAS_ACADEMICO.INSCRIBIR, async ({ params, request }) => {
        pedido = {
          cursoId: params.cursoId,
          body: await request.json(),
          auth: request.headers.get('authorization'),
        };
        return HttpResponse.json(creada, { status: 201 });
      }),
    );
    const res = await e2e.post('/inscripciones', { cursoId: '1009' });
    expect(res.status).toBe(201);
    // El 201 del Módulo 9 no trae el curso: es el que se pidió
    expect(res.body).toEqual({
      id: '5007',
      cursoId: '1009',
      estado: 'INSCRIPTO',
      fecha: '2026-10-04',
    });
    expect(contrato.validar('post', '/inscripciones', 201, res.body).errores).toEqual([]);
    expect(pedido).toEqual({
      cursoId: '1009',
      body: { alumnoId: ALUMNO },
      auth: `Bearer ${e2e.token}`,
    });
  });

  it('ignora un alumnoId en el cuerpo: el alumno es siempre el del token', async () => {
    let body: unknown;
    e2e.server.use(
      http.post(RUTAS_ACADEMICO.INSCRIBIR, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(creada, { status: 201 });
      }),
    );
    await e2e.post('/inscripciones', { cursoId: 'c', alumnoId: 'otro-alumno' });
    expect(body).toEqual({ alumnoId: ALUMNO });
  });

  it.each([
    ['sin cursoId', {}],
    ['cursoId vacío', { cursoId: '' }],
    ['cursoId numérico', { cursoId: 42 }],
  ])('400 SOLICITUD_INVALIDA %s, sin llamar al Módulo 9', async (_caso, body) => {
    const res = await e2e.post('/inscripciones', body);
    expect(res.status).toBe(400);
    expect(cuerpo(res)).toMatchObject({ code: 'SOLICITUD_INVALIDA' });
    expect(contrato.validar('post', '/inscripciones', 400, cuerpo(res)).errores).toEqual([]);
  });

  it.each(Object.keys(rechazos))(
    'rechazo del Módulo 9 (%s) → 409 INSCRIPCION_RECHAZADA con su detalle, según el contrato',
    async (caso) => {
      const rechazo = rechazos[caso]!;
      e2e.server.use(
        http.post(RUTAS_ACADEMICO.INSCRIBIR, () =>
          HttpResponse.json(rechazo, { status: rechazo.status }),
        ),
      );
      const res = await e2e.post('/inscripciones', { cursoId: 'c' });
      expect(res.status).toBe(409);
      expect(res.type).toBe('application/problem+json');
      expect(cuerpo(res)).toMatchObject({
        code: 'INSCRIPCION_RECHAZADA',
        detail: rechazo.detail,
        modulo: 'GESTION_ACADEMICA',
      });
      expect(contrato.validar('post', '/inscripciones', 409, cuerpo(res)).errores).toEqual([]);
    },
  );

  it('un 400 de validación del Módulo 9 no es un rechazo: es 502', async () => {
    e2e.server.use(
      http.post(RUTAS_ACADEMICO.INSCRIBIR, () =>
        HttpResponse.json({ code: 'VALIDATION_ERROR', status: 400 }, { status: 400 }),
      ),
    );
    const res = await e2e.post('/inscripciones', { cursoId: 'c' });
    expect(res.status).toBe(502);
    expect(cuerpo(res)).toMatchObject({ modulo: 'GESTION_ACADEMICA' });
  });

  it('una comisión inexistente es 404 CURSO_NO_ENCONTRADO', async () => {
    e2e.server.use(
      http.post(RUTAS_ACADEMICO.INSCRIBIR, () =>
        HttpResponse.json({ code: 'RESOURCE_NOT_FOUND' }, { status: 404 }),
      ),
    );
    const res = await e2e.post('/inscripciones', { cursoId: 'no-existe' });
    expect(res.status).toBe(404);
    expect(cuerpo(res)).toMatchObject({ code: 'CURSO_NO_ENCONTRADO' });
    expect(contrato.validar('post', '/inscripciones', 404, cuerpo(res)).errores).toEqual([]);
  });

  it.each([
    [503, 'UPSTREAM_UNAVAILABLE'],
    [502, 'UPSTREAM_INVALID'],
    [504, 'UPSTREAM_TIMEOUT'],
  ])('Gateway %i → %s y no se reintenta', async (status, code) => {
    let llamadas = 0;
    e2e.server.use(
      http.post(RUTAS_ACADEMICO.INSCRIBIR, () => {
        llamadas++;
        return new HttpResponse(null, { status });
      }),
    );
    const res = await e2e.post('/inscripciones', { cursoId: 'c' });
    expect(res.status).toBe(status);
    expect(cuerpo(res)).toMatchObject({ code, modulo: 'GESTION_ACADEMICA' });
    expect(contrato.validar('post', '/inscripciones', status, cuerpo(res)).errores).toEqual([]);
    expect(llamadas).toBe(1);
  });
});
