import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiHeader,
  ApiOkResponse,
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
import { ListAsesorasUseCase } from '../application/list-asesoras.use-case';
import { RegisterAsesoraUseCase } from '../application/register-asesora.use-case';
import { AsesorasPageDto, ListAsesorasQueryDto } from './list-asesoras.dto';
import { RegistrationDto, RegistrationResponseDto } from './registration.dto';

@ApiTags('asesoras')
@ApiHeader({
  name: GERENTE_HEADER,
  required: true,
  description: 'Usuario de la gerente (ej. gerente052)',
})
@UseGuards(GerenteGuard)
@Controller('v1')
export class AsesorasController {
  constructor(
    private readonly registerAsesora: RegisterAsesoraUseCase,
    private readonly listAsesoras: ListAsesorasUseCase,
  ) {}

  @Post('asesoras')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(IdempotencyInterceptor)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description: 'UUID por intención de envío; los reintentos lo reutilizan',
  })
  @ApiCreatedResponse({ type: RegistrationResponseDto })
  @ApiBadRequestResponse({ description: 'Datos inválidos (con campos)' })
  @ApiUnauthorizedResponse({ description: 'Falta o no se reconoce la gerente' })
  @ApiForbiddenResponse({ description: 'La zona no es la de la gerente' })
  @ApiConflictResponse({
    description: 'La persona ya tiene una vinculación activa o pendiente de cartera',
  })
  async create(
    @Body() dto: RegistrationDto,
    @CurrentGerente() gerente: Gerente,
  ): Promise<RegistrationResponseDto> {
    return this.registerAsesora.execute(dto, gerente);
  }

  @Get('zonas/:zonaId/asesoras')
  @ApiOkResponse({ type: AsesorasPageDto })
  @ApiBadRequestResponse({ description: 'Parámetros inválidos' })
  @ApiForbiddenResponse({ description: 'La zona no es la de la gerente' })
  async list(
    @Param('zonaId') zonaId: string,
    @Query() query: ListAsesorasQueryDto,
    @CurrentGerente() gerente: Gerente,
  ): Promise<AsesorasPageDto> {
    return this.listAsesoras.execute(zonaId, gerente, {
      estados: query.estado,
      pagina: query.pagina,
      tamano: query.tamano,
    });
  }
}
