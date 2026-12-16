import { Module } from '@nestjs/common';
import { InscribirAsesoraUseCase } from './application/inscribir-asesora.use-case';
import { AsesoraRepository } from './domain/asesora.repository';
import { AsesorasController } from './http/asesoras.controller';
import { PrismaAsesoraRepository } from './infrastructure/prisma-asesora.repository';

@Module({
  controllers: [AsesorasController],
  providers: [
    InscribirAsesoraUseCase,
    { provide: AsesoraRepository, useClass: PrismaAsesoraRepository },
  ],
})
export class AsesorasModule {}
