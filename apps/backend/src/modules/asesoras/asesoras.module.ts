import { Module } from '@nestjs/common';
import { ListAsesorasUseCase } from './application/list-asesoras.use-case';
import { RegisterAsesoraUseCase } from './application/register-asesora.use-case';
import { AsesoraRepository } from './domain/asesora.repository';
import { AsesorasController } from './http/asesoras.controller';
import { PrismaAsesoraRepository } from './infrastructure/prisma-asesora.repository';

@Module({
  controllers: [AsesorasController],
  providers: [
    RegisterAsesoraUseCase,
    ListAsesorasUseCase,
    { provide: AsesoraRepository, useClass: PrismaAsesoraRepository },
  ],
})
export class AsesorasModule {}
