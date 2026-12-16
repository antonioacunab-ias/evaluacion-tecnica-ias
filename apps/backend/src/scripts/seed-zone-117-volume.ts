import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { EstadoAsesora, PrismaClient } from '../generated/prisma/client';
import { DataProtection } from '../infrastructure/crypto/data-protection';

/**
 * Completa la zona 117 hasta los totales de la tabla de zonas (sección 4.1):
 * 38.912 registros = 2.140 activas + 37 en pendiente de cartera + 36.735 retiradas.
 * Idempotente: cuenta lo que ya existe (incluida la semilla) y solo inserta lo que falta.
 */
const ZONE = '117';
const TARGET: Record<EstadoAsesora, number> = {
  activa: 2140,
  pendiente_cartera: 37,
  retirada: 36735,
};
const FIRST_NAMES = [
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
  'Beatriz',
  'Claudia',
  'Daniela',
  'Erika',
  'Fernanda',
  'Gabriela',
  'Isabel',
  'Jimena',
  'Karen',
  'Laura',
  'Mónica',
  'Nidia',
  'Olga',
  'Patricia',
  'Rosa',
  'Sofía',
  'Tatiana',
  'Valentina',
];
const LAST_NAMES = [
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
  'Agudelo',
  'Bedoya',
  'Castaño',
  'Duque',
  'Echeverri',
  'Franco',
  'García',
  'Hincapié',
  'Isaza',
  'Jaramillo',
  'Lopera',
  'Mejía',
  'Naranjo',
  'Orozco',
  'Palacio',
  'Quintero',
  'Rendón',
  'Salazar',
  'Tobón',
  'Uribe',
  'Valencia',
  'Yepes',
  'Álvarez',
  'Betancur',
  'Correa',
  'Díaz',
  'Estrada',
  'Flórez',
];
// Reparto de categorías aproximado al de una red real: la mayoría Bronce.
const CATEGORY_BY_DECILE = [
  'Bronce',
  'Bronce',
  'Bronce',
  'Bronce',
  'Bronce',
  'Bronce',
  'Plata',
  'Plata',
  'Plata',
  'Oro',
] as const;
const BATCH_SIZE = 2000;

/** Completa la zona 117 hasta los totales del enunciado. La usan este script y la prueba de rendimiento. */
export async function seedZone117Volume(
  prisma: PrismaClient,
  protection: DataProtection,
): Promise<void> {
  const start = performance.now();
  let sequence = await prisma.asesora.count({ where: { zonaId: ZONE } });

  for (const estado of Object.keys(TARGET) as EstadoAsesora[]) {
    const existing = await prisma.asesora.count({ where: { zonaId: ZONE, estado } });
    const missing = TARGET[estado] - existing;
    for (let done = 0; done < missing; done += BATCH_SIZE) {
      const rows = Array.from({ length: Math.min(BATCH_SIZE, missing - done) }, () => {
        const i = sequence++;
        // Documentos sintéticos en un rango que no choca con la semilla.
        const number = String(1500000000 + i);
        return {
          tipoDocumento: 'CC' as const,
          documentoHash: protection.documentIndex('CC', number),
          documentoCifrado: protection.encrypt(number),
          // Índices independientes: 30 nombres × 40 × 40 apellidos = 48.000 combinaciones distintas.
          nombres: FIRST_NAMES[(i * 7 + Math.floor(i / 1600)) % FIRST_NAMES.length],
          categoria: CATEGORY_BY_DECILE[(i * 3) % 10],
          apellidos: `${LAST_NAMES[(i * 13) % LAST_NAMES.length]} ${LAST_NAMES[(Math.floor(i / 40) * 17 + 5) % LAST_NAMES.length]}`,
          fechaNacimiento: new Date(1960 + (i % 40), i % 12, 1 + (i % 28)),
          celular: `3${String(100000000 + i).slice(-9)}`,
          zonaId: ZONE,
          estado,
          saldoPendiente: estado === 'pendiente_cartera' ? 50000 + (i % 10) * 10000 : 0,
          fechaRetiro:
            estado === 'retirada' ? new Date(2012 + (i % 13), i % 12, 1 + (i % 28)) : null,
        };
      });
      await prisma.asesora.createMany({ data: rows, skipDuplicates: true });
    }
    console.log(`${estado}: había ${existing}, se insertaron ${Math.max(missing, 0)}`);
  }

  const total = await prisma.asesora.count({ where: { zonaId: ZONE } });
  console.log(`Zona ${ZONE}: ${total} registros en ${Math.round(performance.now() - start)} ms.`);
}

async function main(): Promise<void> {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  const protection = new DataProtection(
    process.env.DATA_ENCRYPTION_KEY ?? '',
    process.env.DATA_HMAC_KEY ?? '',
  );
  await seedZone117Volume(prisma, protection);
  await prisma.$disconnect();
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
