import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayNotEmpty, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import type { AsesoraStatus } from '../domain/asesora';
import { DEFAULT_ESTADOS } from '../application/list-asesoras.use-case';

const ESTADOS: AsesoraStatus[] = ['activa', 'pendiente_cartera', 'retirada'];
export const MAX_PAGE_SIZE = 100;

/** ?estado=activa,pendiente_cartera&pagina=1&tamano=50 */
export class ListAsesorasQueryDto {
  @ApiPropertyOptional({
    example: 'activa,pendiente_cartera',
    description: 'Estados separados por coma',
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.split(',').map((v) => v.trim()) : value,
  )
  @ArrayNotEmpty()
  @IsIn(ESTADOS, { each: true })
  estado: AsesoraStatus[] = DEFAULT_ESTADOS;

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  pagina = 1;

  // Máximo 100 filas: ~15 KB por página, muy por debajo del límite de 100 KB (sección 6).
  @ApiPropertyOptional({ default: 50, minimum: 1, maximum: MAX_PAGE_SIZE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  tamano = 50;
}

export class AsesoraSummaryDto {
  @ApiProperty({ example: 'A-0090017' })
  codigo: string;

  @ApiProperty({ example: 'Daniela Pérez Linares' })
  nombreCompleto: string;

  @ApiProperty({ example: '•••••••098' })
  celular: string;

  @ApiProperty({ enum: ESTADOS })
  estado: string;

  @ApiProperty({ enum: ['Bronce', 'Plata', 'Oro'] })
  categoria: string;
}

export class AsesorasPageDto {
  @ApiProperty({ type: [AsesoraSummaryDto] })
  items: AsesoraSummaryDto[];

  @ApiProperty()
  pagina: number;

  @ApiProperty()
  tamano: number;

  @ApiProperty()
  total: number;
}
