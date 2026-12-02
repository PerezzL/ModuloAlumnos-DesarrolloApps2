import { describe, expect, it } from 'vitest';
import { fixture } from '../../test/fixtures';
import type { InscripcionAlumno } from '../modulos/academico/academico.modelo';
import { aInscripciones } from '../modulos/academico/academico.mapper';
import { aHistorial } from './historial';

const inscripciones = aInscripciones(fixture('academic/inscripciones-alumno.provisional.json'));

const inscripcion = (cursoId: string, cambios: Partial<InscripcionAlumno> = {}) => ({
  cursoId,
  asignatura: { id: cursoId, nombre: cursoId },
  periodo: { id: 'p', nombre: 'p' },
  estado: 'APROBADO' as const,
  notaFinal: null,
  ...cambios,
});

describe('historial académico', () => {
  const historial = aHistorial(inscripciones);

  it('del período más reciente al más antiguo; en el mismo día, en el orden en que llegaron', () => {
    expect(historial.map((c) => c.cursoId)).toEqual([
      '1005',
      '1006',
      '1004',
      '1001',
      '1002',
      '1003',
    ]);
  });

  it('cada cursada con materia, período, nota y situación', () => {
    expect(historial.find((c) => c.cursoId === '1001')).toEqual({
      cursoId: '1001',
      asignatura: { id: '101', codigo: '3.4.069', nombre: 'Programación I' },
      periodo: { id: '1', nombre: '2° cuatrimestre 2025' },
      notaFinal: 8,
      estado: 'APROBADO',
      enCurso: false,
    });
  });

  it('sin nota final queda null, no cero', () => {
    expect(historial.find((c) => c.estado === 'LIBRE')?.notaFinal).toBeNull();
    expect(historial.find((c) => c.cursoId === '1005')?.notaFinal).toBeNull();
  });

  it('la nota final es la del Módulo 9, aunque la situación diga APROBADO', () => {
    expect(aHistorial([inscripcion('c', { notaFinal: 8 })])[0]!.notaFinal).toBe(8);
  });

  it.each([
    ['INSCRIPTO', true],
    ['CURSANDO', true],
    ['BAJA', false],
    ['REGULAR', false],
    ['LIBRE', false],
    ['APROBADO', false],
    ['DESAPROBADO', false],
  ] as const)('%s → enCurso %s', (estado, enCurso) => {
    expect(aHistorial([inscripcion('c', { estado })])[0]!.enCurso).toBe(enCurso);
  });

  it('el período manda sobre la fecha de inscripción', () => {
    const resultado = aHistorial([
      inscripcion('anterior', { inicioPeriodo: '2026-03-16', fecha: '2026-08-01' }),
      inscripcion('posterior', { inicioPeriodo: '2026-08-10', fecha: '2026-07-20' }),
    ]);
    expect(resultado.map((c) => c.cursoId)).toEqual(['posterior', 'anterior']);
  });

  it('las que no tienen fecha van al final, en el orden en que llegaron', () => {
    const resultado = aHistorial([
      inscripcion('sin-fecha-1'),
      inscripcion('vieja', { fecha: '2025-01-01' }),
      inscripcion('sin-fecha-2'),
      inscripcion('nueva', { fecha: '2026-01-01' }),
    ]);
    expect(resultado.map((c) => c.cursoId)).toEqual([
      'nueva',
      'vieja',
      'sin-fecha-1',
      'sin-fecha-2',
    ]);
  });

  it('sin inscripciones, historial vacío', () => {
    expect(aHistorial([])).toEqual([]);
  });
});
