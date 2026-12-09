import { Injectable, Logger } from '@nestjs/common';
import type { Perfil } from '@uadenet/api-types';
import type { Alumno } from '../auth/alumno.decorator';
import { AcademicoAdapter } from '../modulos/academico/academico.adapter';
import { BackofficeAdapter } from '../modulos/backoffice/backoffice.adapter';

/**
 * `GET /me`: identidad de CORE (el token) + ficha de Backoffice + nombres de la carrera y del
 * plan del Módulo 9. El id de la carrera sale del token (`careerIds`) y, si no lo trae, de
 * Backoffice; el del plan, igual (`planIds`). Si un nombre no se puede resolver, el perfil
 * sale igual sin ese campo: son datos provisionales y de presentación.
 */
@Injectable()
export class PerfilService {
  private readonly logger = new Logger(PerfilService.name);

  constructor(
    private readonly backoffice: BackofficeAdapter,
    private readonly academico: AcademicoAdapter,
  ) {}

  async perfil(alumno: Alumno): Promise<Perfil> {
    const { perfil, carreraId } = await this.backoffice.ficha(alumno);
    if (carreraId === null) return perfil;
    const planId = perfil.planId ?? null;
    const [carrera, plan] = await Promise.all([
      this.nombreCarrera(carreraId),
      planId === null ? null : this.nombrePlan(carreraId, planId),
    ]);
    return {
      ...perfil,
      ...(carrera !== null && { carrera }),
      ...(plan !== null && { plan }),
    };
  }

  private async nombreCarrera(carreraId: string): Promise<string | null> {
    try {
      const nombre = await this.academico.nombreCarrera(carreraId);
      if (nombre === null) this.logger.warn({ carreraId }, 'El Módulo 9 no conoce la carrera');
      return nombre;
    } catch (error) {
      this.logger.warn({ err: error }, 'No se pudo obtener el nombre de la carrera');
      return null;
    }
  }

  private async nombrePlan(carreraId: string, planId: string): Promise<string | null> {
    try {
      const nombre = await this.academico.nombrePlan(carreraId, planId);
      if (nombre === null) {
        this.logger.warn({ carreraId, planId }, 'El Módulo 9 no conoce el plan de la carrera');
      }
      return nombre;
    } catch (error) {
      this.logger.warn({ err: error }, 'No se pudo obtener el nombre del plan');
      return null;
    }
  }
}
