import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDefined, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';

/**
 * El DTO solo valida la FORMA (tipos y longitudes máximas) y rechaza campos no declarados.
 * Las reglas de negocio (documento por tipo, edad, celular, cuenta, autorización) las aplica el
 * dominio, para que haya una sola fuente de verdad (registration-rules.ts).
 */
export class PaymentAccountDto {
  @ApiProperty({ enum: ['BANCOLOMBIA', 'DAVIVIENDA', 'BOGOTA', 'BBVA'] })
  @IsString()
  banco: string;

  @ApiProperty({ enum: ['AHORROS', 'CORRIENTE'] })
  @IsString()
  tipo: string;

  @ApiProperty({ example: '1234567890', description: '10 a 16 dígitos' })
  @IsString()
  @MaxLength(16)
  numero: string;
}

export class RegistrationDto {
  @ApiProperty({ enum: ['CC', 'CE', 'PPT'] })
  @IsString()
  tipoDocumento: string;

  @ApiProperty({ example: '43912876' })
  @IsString()
  @MaxLength(10)
  numeroDocumento: string;

  @ApiProperty({ example: 'Luz Marina' })
  @IsString()
  @MaxLength(100)
  nombres: string;

  @ApiProperty({ example: 'Restrepo Gil' })
  @IsString()
  @MaxLength(100)
  apellidos: string;

  @ApiProperty({ example: '1979-03-14' })
  @IsString()
  fechaNacimiento: string;

  @ApiProperty({ example: '3104521876' })
  @IsString()
  celular: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(254)
  correo?: string;

  @ApiProperty({ example: '052' })
  @IsString()
  zonaId: string;

  @ApiProperty({ type: PaymentAccountDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => PaymentAccountDto)
  cuentaPago: PaymentAccountDto;

  @ApiProperty({ description: 'Debe ser true: autorización expresa (Ley 1581 de 2012)' })
  @IsDefined()
  autorizaTratamientoDatos: unknown;
}

export class RegistrationResponseDto {
  @ApiProperty({ example: 'A-0090019' })
  codigo: string;

  @ApiProperty({ enum: ['activa', 'pendiente_cartera'] })
  estado: string;

  @ApiProperty({ enum: ['Bronce', 'Plata', 'Oro'] })
  categoria: string;
}
