import { http, HttpResponse } from 'msw';
import { BO, GW } from './app-e2e';
import { fixture } from './fixtures';

const M2 = `${GW}/api/v1/teacher/students/:alumnoId`;

/** Rutas por alumno del Módulo 2 detrás del Gateway simulado, y la ficha de un docente */
export const RUTAS_DOCENTE = {
  ASISTENCIA: `${M2}/courses/:cursoId/attendance`,
  NOTAS: `${M2}/courses/:cursoId/grades`,
  USUARIO: `${BO}/users/:userId`,
} as const;

/** Fixture del Módulo 2 por curso; un curso sin datos es 404, como en el CORE falso */
const porCurso = (archivo: string, cursoId: unknown) => {
  const datos = fixture<Record<string, unknown>>(archivo);
  const id = String(cursoId);
  return Object.hasOwn(datos, id)
    ? HttpResponse.json(datos[id] as object)
    : HttpResponse.json({ code: 'NOT_FOUND' }, { status: 404 });
};

/** Módulo 2 y Backoffice (fichas de docentes) respondiendo con sus fixtures */
export function docenteConFixtures() {
  return [
    http.get(RUTAS_DOCENTE.ASISTENCIA, ({ params }) =>
      porCurso('teacher/attendance.json', params.cursoId),
    ),
    http.get(RUTAS_DOCENTE.NOTAS, ({ params }) => porCurso('teacher/grades.json', params.cursoId)),
    http.get(RUTAS_DOCENTE.USUARIO, ({ params }) =>
      porCurso('backoffice/users.json', params.userId),
    ),
  ];
}
