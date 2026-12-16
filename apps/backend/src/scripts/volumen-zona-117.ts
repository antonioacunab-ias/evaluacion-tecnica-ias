import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { EstadoAsesora, PrismaClient } from '../generated/prisma/client';
import { DataProtection } from '../infrastructure/crypto/data-protection';

/**
 * Completa la zona 117 hasta los totales de la tabla de zonas (sección 4.1):
 * 38.912 registros = 2.140 activas + 37 en pendiente de cartera + 36.735 retiradas.
 * Idempotente: cuenta lo que ya existe (incluida la semilla) y solo inserta lo que falta.
 */
const ZONA = '117';
const OBJETIVO: Record<EstadoAsesora, number> = {
  activa: 2140,
  pendiente_cartera: 37,
  retirada: 36735,
};
const NOMBRES = [
  'Ana',
  'Luz',
  'Marta',
  'Sandra',
  'Paola',
  'Diana',
  'Carolina',
  'Gloria',
  'Liliana',
  'Yuliana',
  'Natalia',
  'Adriana',
];
const APELLIDOS = [
  'Zapata',
  'Restrepo',
  'Gómez',
  'Londoño',
  'Ospina',
  'Arango',
  'Cardona',
  'Montoya',
  'Giraldo',
  'Muñoz',
  'Vélez',
  'Henao',
];
const LOTE = 2000;

async function generar(): Promise<void> {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  const protection = new DataProtection(
    process.env.DATA_ENCRYPTION_KEY ?? '',
    process.env.DATA_HMAC_KEY ?? '',
  );
  const inicio = performance.now();
  let secuencia = await prisma.asesora.count({ where: { zonaId: ZONA } });

  for (const estado of Object.keys(OBJETIVO) as EstadoAsesora[]) {
    const existentes = await prisma.asesora.count({ where: { zonaId: ZONA, estado } });
    const faltantes = OBJETIVO[estado] - existentes;
    for (let hecho = 0; hecho < faltantes; hecho += LOTE) {
      const filas = Array.from({ length: Math.min(LOTE, faltantes - hecho) }, () => {
        const i = secuencia++;
        // Documentos sintéticos en un rango que no choca con la semilla.
        const numero = String(1500000000 + i);
        return {
          tipoDocumento: 'CC' as const,
          documentoHash: protection.documentIndex('CC', numero),
          documentoCifrado: protection.encrypt(numero),
          nombres: NOMBRES[i % NOMBRES.length],
          apellidos: `${APELLIDOS[i % APELLIDOS.length]} ${APELLIDOS[(i * 7) % APELLIDOS.length]}`,
          fechaNacimiento: new Date(1960 + (i % 40), i % 12, 1 + (i % 28)),
          celular: `3${String(100000000 + i).slice(-9)}`,
          zonaId: ZONA,
          estado,
          saldoPendiente: estado === 'pendiente_cartera' ? 50000 + (i % 10) * 10000 : 0,
          fechaRetiro:
            estado === 'retirada' ? new Date(2012 + (i % 13), i % 12, 1 + (i % 28)) : null,
        };
      });
      await prisma.asesora.createMany({ data: filas, skipDuplicates: true });
    }
    console.log(`${estado}: había ${existentes}, se insertaron ${Math.max(faltantes, 0)}`);
  }

  const total = await prisma.asesora.count({ where: { zonaId: ZONA } });
  console.log(`Zona ${ZONA}: ${total} registros en ${Math.round(performance.now() - inicio)} ms.`);
  await prisma.$disconnect();
}

generar().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
