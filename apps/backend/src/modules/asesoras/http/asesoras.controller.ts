import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import {
  CurrentGerente,
  GERENTE_HEADER,
  GerenteGuard,
} from '../../../common/gerente/gerente.guard';
import type { Gerente } from '../../../common/gerente/gerente.guard';
import { IdempotencyInterceptor } from '../../../common/idempotency/idempotency.interceptor';
import { InscribirAsesoraUseCase } from '../application/inscribir-asesora.use-case';
import { InscripcionDto, InscripcionResponseDto } from './inscripcion.dto';

@ApiTags('asesoras')
@ApiHeader({
  name: GERENTE_HEADER,
  required: true,
  description: 'Usuario de la gerente (ej. gerente052)',
})
@UseGuards(GerenteGuard)
@Controller('v1')
export class AsesorasController {
  constructor(private readonly inscribir: InscribirAsesoraUseCase) {}

  @Post('asesoras')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(IdempotencyInterceptor)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'UUID por intención de envío; los reintentos lo reutilizan',
  })
  @ApiCreatedResponse({ type: InscripcionResponseDto })
  @ApiBadRequestResponse({ description: 'Datos inválidos (con campos)' })
  @ApiUnauthorizedResponse({ description: 'Falta o no se reconoce la gerente' })
  @ApiForbiddenResponse({ description: 'La zona no es la de la gerente' })
  @ApiConflictResponse({
    description: 'La persona ya tiene una vinculación activa o pendiente de cartera',
  })
  async crear(
    @Body() dto: InscripcionDto,
    @CurrentGerente() gerente: Gerente,
  ): Promise<InscripcionResponseDto> {
    return this.inscribir.execute(dto, gerente);
  }
}
