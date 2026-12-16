-- CreateEnum
CREATE TYPE "EstadoIdempotencia" AS ENUM ('PROCESANDO', 'COMPLETADA');

-- AlterTable
ALTER TABLE "asesoras" ALTER COLUMN "codigo" SET DEFAULT ('A-' || lpad(nextval('asesora_codigo_seq')::text, 7, '0'));

-- CreateTable
CREATE TABLE "claves_idempotencia" (
    "alcance" TEXT NOT NULL,
    "clave" TEXT NOT NULL,
    "huella_solicitud" CHAR(64) NOT NULL,
    "estado" "EstadoIdempotencia" NOT NULL,
    "codigo_respuesta" INTEGER,
    "respuesta" JSONB,
    "expira_en" TIMESTAMPTZ NOT NULL,
    "creado_en" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claves_idempotencia_pkey" PRIMARY KEY ("alcance","clave")
);

-- CreateIndex
CREATE INDEX "claves_idempotencia_expira_en_idx" ON "claves_idempotencia"("expira_en");
