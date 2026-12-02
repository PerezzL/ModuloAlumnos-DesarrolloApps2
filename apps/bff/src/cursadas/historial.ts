import type { CursadaResumen } from '@uadenet/api-types';
import type { InscripcionAlumno } from '../modulos/academico/academico.modelo';

const EN_CURSO: ReadonlySet<CursadaResumen['estado']> = new Set(['INSCRIPTO', 'CURSANDO']);

/** Compara fechas `YYYY-MM-DD`, más reciente primero; sin fecha, al final */
const masReciente = (a?: string, b?: string) =>
  a === b ? 0 : a === undefined ? 1 : b === undefined ? -1 : b.localeCompare(a);

/**
 * De la más reciente a la más antigua: por inicio del período y, dentro del mismo período,
 * por fecha de inscripción (los ids son opacos: no se ordenan). Sin fechas, van al final en
 * el orden en que llegaron.
 */
export const masRecientesPrimero = (inscripciones: InscripcionAlumno[]) =>
  [...inscripciones].sort(
    (a, b) => masReciente(a.inicioPeriodo, b.inicioPeriodo) || masReciente(a.fecha, b.fecha),
  );

/**
 * Una inscripción como cursada. Situación y nota final son el resultado oficial que guarda el
 * Módulo 9 (fuente única, acordada con los Módulos 2 y 9): el portal no calcula ninguna.
 */
export const aCursadaResumen = (i: InscripcionAlumno): CursadaResumen => ({
  cursoId: i.cursoId,
  asignatura: i.asignatura,
  periodo: i.periodo,
  notaFinal: i.notaFinal,
  estado: i.estado,
  enCurso: EN_CURSO.has(i.estado),
});

/** Inscripciones del alumno → historial, de la más reciente a la más antigua */
export function aHistorial(inscripciones: InscripcionAlumno[]): CursadaResumen[] {
  return masRecientesPrimero(inscripciones).map(aCursadaResumen);
}
