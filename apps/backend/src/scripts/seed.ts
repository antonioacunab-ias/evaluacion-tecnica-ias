import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, TipoDocumento, EstadoAsesora, Categoria } from '../generated/prisma/client';
import { DataProtection } from '../infrastructure/crypto/data-protection';

/** Datos semilla de la sección 4.1 del enunciado. Idempotente: se puede ejecutar varias veces. */
const ZONAS = [
  { id: '052', nombre: 'Bello Centro', usuarioGerente: 'gerente052' },
  { id: '117', nombre: 'Medellín Norte', usuarioGerente: 'gerente117' },
  { id: '204', nombre: 'Santa Rosa de Osos', usuarioGerente: 'gerente204' },
];

// codigo,tipo_documento,numero_documento,nombres,apellidos,fecha_nacimiento,celular,zona_id,estado,categoria,saldo_pendiente,fecha_retiro
const ASESORAS = `
A-0081234,CC,43912876,Luz Marina,Restrepo Gil,1979-03-14,3104521876,052,activa,Oro,0,
A-0076540,CC,1036654321,Yesenia,Cardona Ríos,1992-11-02,3157789012,052,retirada,Bronce,0,2025-07-18
A-0069911,CC,21456789,María Eugenia,Zapata Úsuga,1968-05-30,3005561234,117,retirada,Plata,184500,2024-02-09
A-0090017,CE,512398,Daniela,Pérez Linares,1999-08-21,3226670098,117,activa,Bronce,0,
A-0090018,PPT,6012345,Rosmary,Gutiérrez Mora,2001-01-11,3019983344,204,activa,Bronce,0,`;

/** Carga zonas y asesoras de la semilla. La usan este script y las pruebas e2e. */
export async function sembrarDatosIniciales(
  prisma: PrismaClient,
  protection: DataProtection,
): Promise<void> {
  for (const zona of ZONAS) {
    await prisma.zona.upsert({ where: { id: zona.id }, update: zona, create: zona });
  }

  for (const line of ASESORAS.trim().split('\n')) {
    const [
      codigo,
      tipo,
      numero,
      nombres,
      apellidos,
      nacimiento,
      celular,
      zonaId,
      estado,
      categoria,
      saldo,
      retiro,
    ] = line.split(',');
    const data = {
      tipoDocumento: tipo as TipoDocumento,
      documentoHash: protection.documentIndex(tipo, numero),
      documentoCifrado: protection.encrypt(numero),
      nombres,
      apellidos,
      fechaNacimiento: new Date(nacimiento),
      celular,
      zonaId,
      estado: estado as EstadoAsesora,
      categoria: categoria as Categoria,
      saldoPendiente: Number(saldo),
      fechaRetiro: retiro ? new Date(retiro) : null,
    };
    await prisma.asesora.upsert({ where: { codigo }, update: data, create: { codigo, ...data } });
  }
}

async function seed(): Promise<void> {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  const protection = new DataProtection(
    process.env.DATA_ENCRYPTION_KEY ?? '',
    process.env.DATA_HMAC_KEY ?? '',
  );
  await sembrarDatosIniciales(prisma, protection);

  console.log(
    `Semilla lista: ${ZONAS.length} zonas y ${ASESORAS.trim().split('\n').length} asesoras.`,
  );
  await prisma.$disconnect();
}

// Solo se ejecuta al llamar el script directamente (no al importarlo desde las pruebas).
if (require.main === module) {
  seed().catch((error: unknown) => {
    console.error(error);
    process.exit(1);
  });
}
