import { cn } from '@/lib/utils';
import { estadoLegible } from './consultas';

/** Color de cada estado de la Tienda. Un estado desconocido queda en gris. */
const TONOS: Record<string, string> = {
  COMPLETED: 'bg-exito-fondo text-exito-texto',
  PENDING_PAYMENT: 'bg-aviso-fondo text-aviso-texto',
  COMPENSATING: 'bg-aviso-fondo text-aviso-texto',
  FAILED: 'bg-peligro-fondo text-peligro-texto',
};

export function EstadoCompra({ estado }: { estado: string }) {
  return (
    <span
      className={cn(
        'rounded-full px-2.5 py-0.5 text-xs font-semibold',
        TONOS[estado] ?? 'bg-fondo text-etiqueta',
      )}
    >
      {estadoLegible(estado)}
    </span>
  );
}
