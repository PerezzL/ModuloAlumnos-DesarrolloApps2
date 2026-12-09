import {
  Bell,
  BookX,
  CalendarClock,
  CalendarSync,
  CalendarX,
  GraduationCap,
  type LucideIcon,
  UtensilsCrossed,
} from 'lucide-react';

const NOTA = {
  etiqueta: 'Nota publicada',
  icono: GraduationCap,
  clases: 'bg-examen/10 text-examen',
};

/** Variante visual por `type`. Un tipo que no conocemos usa la genérica. */
const VARIANTES: Record<string, { etiqueta: string; icono: LucideIcon; clases: string }> = {
  EXAM_RESULT_PUBLISHED: NOTA,
  TEACHER_EXAM_RESULT_PUBLISHED: NOTA,
  LIBRARY_PENALTY_APPLIED: {
    etiqueta: 'Sanción de biblioteca',
    icono: BookX,
    clases: 'bg-peligro-fondo text-peligro-texto',
  },
  DINING_NO_SHOW: {
    etiqueta: 'Falta al comedor',
    icono: UtensilsCrossed,
    clases: 'bg-peligro-fondo text-peligro-texto',
  },
  EVENT_REMINDER: {
    etiqueta: 'Recordatorio de evento',
    icono: CalendarClock,
    clases: 'bg-evento/10 text-evento',
  },
  EVENT_RESCHEDULED: {
    etiqueta: 'Evento reprogramado',
    icono: CalendarSync,
    clases: 'bg-evento/10 text-evento',
  },
  EVENT_CANCELLED: {
    etiqueta: 'Evento cancelado',
    icono: CalendarX,
    clases: 'bg-peligro-fondo text-peligro-texto',
  },
};

const GENERICA = { etiqueta: 'Notificación', icono: Bell, clases: 'bg-fondo text-etiqueta' };

export const varianteDe = (tipo: string) => VARIANTES[tipo] ?? GENERICA;
