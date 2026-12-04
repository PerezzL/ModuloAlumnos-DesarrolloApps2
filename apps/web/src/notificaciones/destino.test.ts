import { describe, expect, it } from 'vitest';
import { destinoDe } from './destino';

const portales = { biblioteca: 'https://biblioteca.test', eventos: 'https://eventos.test/' };

describe('traducción de actionUrl', () => {
  it.each([
    ['EXAM_RESULT_PUBLISHED', '/student/courses/curso-bd1/exams/101'],
    ['EXAM_RESULT_PUBLISHED', '/cursadas/curso-bd1/notas/101'],
    ['TEACHER_EXAM_RESULT_PUBLISHED', '/student/courses/curso-bd1/exams/101'],
    ['TEACHER_EXAM_RESULT_PUBLISHED', '/cursadas/curso-bd1/notas/101'],
  ])('nota de examen, %s %s → pantalla propia del detalle de la nota', (tipo, url) => {
    expect(destinoDe(tipo, url, portales)).toEqual({
      tipo: 'interno',
      ruta: '/cursadas/curso-bd1/notas/101',
    });
  });

  it('sanción → detalle del préstamo en el portal de Biblioteca', () => {
    expect(destinoDe('LIBRARY_PENALTY_APPLIED', '/prestamos/loan-1', portales)).toEqual({
      tipo: 'externo',
      url: 'https://biblioteca.test/prestamos/loan-1',
      portal: 'Biblioteca',
    });
  });

  it('portal con ruta base: relativa o absoluta debajo de esa ruta, sin duplicarla', () => {
    const conBase = { ...portales, biblioteca: 'https://asignia.app/uade-net' };
    const esperado = {
      tipo: 'externo',
      url: 'https://asignia.app/uade-net/prestamos/loan-1',
      portal: 'Biblioteca',
    };
    expect(destinoDe('LIBRARY_PENALTY_APPLIED', '/prestamos/loan-1', conBase)).toEqual(esperado);
    expect(
      destinoDe(
        'LIBRARY_PENALTY_APPLIED',
        'https://asignia.app/uade-net/prestamos/loan-1',
        conBase,
      ),
    ).toEqual(esperado);
    expect(
      destinoDe('LIBRARY_PENALTY_APPLIED', 'https://asignia.app/otro/prestamos/loan-1', conBase),
    ).toBeNull();
    expect(
      destinoDe('LIBRARY_PENALTY_APPLIED', 'https://asignia.app/uade-netx/prestamos/l', conBase),
    ).toBeNull();
  });

  it.each(['EVENT_REMINDER', 'EVENT_RESCHEDULED', 'EVENT_CANCELLED'])(
    '%s → detalle del evento en el portal de Eventos, relativo o absoluto al mismo origen',
    (tipo) => {
      const esperado = (ruta: string) => ({
        tipo: 'externo',
        url: `https://eventos.test${ruta}`,
        portal: 'Eventos',
      });
      // `/eventos/{id}` es la ruta real del front del Módulo 6; `/events/{id}`, la del catálogo
      for (const ruta of ['/eventos/ev-1', '/events/ev-1']) {
        expect(destinoDe(tipo, ruta, portales)).toEqual(esperado(ruta));
        expect(destinoDe(tipo, `https://eventos.test${ruta}`, portales)).toEqual(esperado(ruta));
      }
    },
  );

  it.each([
    ['vacío', 'EVENT_REMINDER', ''],
    ['null', 'EVENT_REMINDER', null],
    ['otro origen', 'EVENT_REMINDER', 'https://malicioso.test/events/ev-1'],
    ['protocolo relativo', 'EVENT_REMINDER', '//malicioso.test/events/ev-1'],
    ['evento de otro origen', 'EVENT_CANCELLED', 'https://malicioso.test/eventos/ev-1'],
    ['otra ruta del portal de Eventos', 'EVENT_RESCHEDULED', '/eventos/ev-1/inscripcion'],
    ['listado de eventos', 'EVENT_REMINDER', '/eventos'],
    ['javascript:', 'LIBRARY_PENALTY_APPLIED', 'javascript:alert(1)'],
    ['formato desconocido', 'TEACHER_EXAM_RESULT_PUBLISHED', '/teacher/exams/123'],
    ['formato anterior', 'TEACHER_EXAM_RESULT_PUBLISHED', '/teacher/courses/c/exams/1'],
    ['path traversal', 'TEACHER_EXAM_RESULT_PUBLISHED', '/student/courses/../exams/x'],
    ['ruta anterior de CORE (sin curso)', 'EXAM_RESULT_PUBLISHED', '/student/subjects/s/results/1'],
    ['tipo desconocido', 'NUEVO_TIPO', '/events/ev-1'],
    ['falta al comedor (sin portal de Comedor)', 'DINING_NO_SHOW', '/dining/reservations/r-1'],
    ['ruta de otro tipo', 'LIBRARY_PENALTY_APPLIED', '/events/ev-1'],
    ['ruta anterior de sanción', 'LIBRARY_PENALTY_APPLIED', '/library/loan-1/penalty'],
  ])('%s → no navega', (_caso, tipo, url) => {
    expect(destinoDe(tipo, url, portales)).toBeNull();
  });

  it('sin portal configurado no sale del portal', () => {
    expect(
      destinoDe('EVENT_REMINDER', '/events/ev-1', { biblioteca: undefined, eventos: undefined }),
    ).toBeNull();
  });
});
