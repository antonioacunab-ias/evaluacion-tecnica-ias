-- Secuencia del código de asesora (A- y siete dígitos). Empieza después del último código de la
-- semilla (A-0090018). La base asigna el número: dos inscripciones simultáneas nunca comparten código.
CREATE SEQUENCE "asesora_codigo_seq" START WITH 90019;

-- CreateEnum
CREATE TYPE "TipoDocumento" AS ENUM ('CC', 'CE', 'PPT');

-- CreateEnum
CREATE TYPE "EstadoAsesora" AS ENUM ('activa', 'pendiente_cartera', 'retirada');

-- CreateEnum
CREATE TYPE "Categoria" AS ENUM ('Bronce', 'Plata', 'Oro');

-- CreateTable
CREATE TABLE "zonas" (
    "id" VARCHAR(3) NOT NULL,
    "nombre" VARCHAR(100) NOT NULL,
    "usuario_gerente" VARCHAR(50) NOT NULL,

    CONSTRAINT "zonas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asesoras" (
    "codigo" VARCHAR(9) NOT NULL DEFAULT ('A-' || lpad(nextval('asesora_codigo_seq')::text, 7, '0')),
    "tipo_documento" "TipoDocumento" NOT NULL,
    "documento_hash" CHAR(64) NOT NULL,
    "documento_cifrado" TEXT NOT NULL,
    "nombres" VARCHAR(100) NOT NULL,
    "apellidos" VARCHAR(100) NOT NULL,
    "fecha_nacimiento" DATE NOT NULL,
    "celular" VARCHAR(10) NOT NULL,
    "correo" VARCHAR(254),
    "zona_id" VARCHAR(3) NOT NULL,
    "estado" "EstadoAsesora" NOT NULL,
    "categoria" "Categoria" NOT NULL DEFAULT 'Bronce',
    "saldo_pendiente" INTEGER NOT NULL DEFAULT 0,
    "fecha_retiro" DATE,
    "cuenta_pago_cifrada" TEXT,
    "autorizacion_datos_en" TIMESTAMPTZ,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "asesoras_pkey" PRIMARY KEY ("codigo")
);

-- CreateIndex
CREATE UNIQUE INDEX "zonas_usuario_gerente_key" ON "zonas"("usuario_gerente");

-- CreateIndex
CREATE UNIQUE INDEX "asesoras_documento_hash_key" ON "asesoras"("documento_hash");

-- CreateIndex
CREATE INDEX "asesoras_zona_id_estado_apellidos_nombres_codigo_idx" ON "asesoras"("zona_id", "estado", "apellidos", "nombres", "codigo");

-- AddForeignKey
ALTER TABLE "asesoras" ADD CONSTRAINT "asesoras_zona_id_fkey" FOREIGN KEY ("zona_id") REFERENCES "zonas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
