import { Injectable } from '@nestjs/common';
import type { Gerente } from '../../../common/gerente/gerente.guard';
import { ForbiddenZone } from '../../../common/gerente/forbidden-zone.error';
import { Asesora, Category, AsesoraStatus } from '../domain/asesora';
import { InvalidRegistration } from '../domain/asesora.errors';
import { AsesoraRepository } from '../domain/asesora.repository';
import {
  PaymentAccount,
  todayInColombia,
  RegistrationRequest,
  DocumentType,
  validateRegistration,
} from '../domain/registration-rules';

export interface RegistrationResult {
  codigo: string;
  estado: AsesoraStatus;
  categoria: Category;
}

@Injectable()
export class RegisterAsesoraUseCase {
  constructor(private readonly asesoras: AsesoraRepository) {}

  /**
   * 1) La zona debe ser la de la gerente (403). 2) Reglas de inscripción (400).
   * 3) Si la persona ya existe: reingreso si está retirada, 409 si no. 4) Si no existe: inscripción created.
   * Las carreras entre peticiones simultáneas las resuelve la base (UNIQUE y escritura condicional).
   */
  async execute(
    request: RegistrationRequest,
    gerente: Gerente,
    now = new Date(),
  ): Promise<RegistrationResult> {
    if (request.zonaId !== gerente.zonaId) throw new ForbiddenZone();

    const errors = validateRegistration(request, todayInColombia(now));
    if (errors.length) throw new InvalidRegistration(errors);

    const type = request.tipoDocumento as DocumentType;
    const data = {
      tipoDocumento: type,
      numeroDocumento: request.numeroDocumento,
      nombres: request.nombres.trim(),
      apellidos: request.apellidos.trim(),
      fechaNacimiento: request.fechaNacimiento,
      celular: request.celular,
      correo: request.correo || undefined,
    };
    const account = request.cuentaPago as PaymentAccount;

    const existing = await this.asesoras.findByDocument(type, request.numeroDocumento);
    if (existing) {
      existing.rejoin(data, gerente.zonaId, account, now);
      await this.asesoras.saveRejoin(existing);
      return {
        codigo: existing.codigo as string,
        estado: existing.estado,
        categoria: existing.categoria,
      };
    }

    const created = Asesora.register(data, gerente.zonaId, account, now);
    const code = await this.asesoras.create(created);
    return { codigo: code, estado: created.estado, categoria: created.categoria };
  }
}
