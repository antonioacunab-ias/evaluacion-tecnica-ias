# Aurora Catálogo — Inscripción de asesoras

Corte vertical de la inscripción de asesoras: el servicio que inscribe y lista las asesoras de una zona, y la pantalla _Asesoras de mi zona_ con la que la gerente las consulta e inscribe.

| Parte           | Stack                                                       |
| --------------- | ----------------------------------------------------------- |
| `apps/backend`  | NestJS 11 · Prisma 7 · PostgreSQL 17 · Jest                 |
| `apps/frontend` | Vue 3.5 · PrimeVue 4 · TanStack Query · Vitest · Playwright |

## Instalar y ejecutar

Requisitos: Node 24.12 o superior, pnpm 11 y Docker.

```bash
pnpm install
cp apps/backend/.env.example apps/backend/.env
pnpm --filter frontend exec playwright install chromium firefox   # navegadores de las pruebas e2e
pnpm db:up                                   # PostgreSQL en Docker
pnpm --filter backend db:migrate             # crea las tablas
pnpm --filter backend db:seed                # zonas y asesoras de la sección 4.1
pnpm --filter backend db:volume              # completa la zona 117 hasta 38.912 registros (~6 s)
pnpm dev                                     # app: http://localhost:5173 · API: http://localhost:3000/api/docs
```

## Probar (un solo comando)

Requiere la base levantada (`pnpm db:up`, que crea también la base de pruebas `app_test`) y los navegadores de Playwright instalados (ver arriba).

```bash
pnpm verify      # lint, tipos y todas las pruebas (backend y frontend)
```

Incluye la **medición de rendimiento** del listado con el volumen de la zona 117
(`apps/backend/test/listing-performance.e2e-spec.ts`: p95 ≤ 300 ms y cuerpo ≤ 100 KB) y la
**revisión automática de accesibilidad** de la pantalla (axe con Playwright).

## API

La gerente se identifica en cada petición con la cabecera `X-Gerente` (por ejemplo, `gerente117`).
**Solo debe exponerse detrás de un gateway o SSO que autentique a la gerente y fije esa cabecera** (supuesto S-01, riesgo R-04).
Documentación interactiva en `http://localhost:3000/api/docs`.

| Endpoint                                                                                 | Respuestas                  |
| ---------------------------------------------------------------------------------------- | --------------------------- |
| `POST /api/v1/asesoras` (cabecera opcional `Idempotency-Key`)                            | 201 · 400 · 401 · 403 · 409 |
| `GET /api/v1/zonas/{zonaId}/asesoras?estado=activa,pendiente_cartera&pagina=1&tamano=50` | 200 · 400 · 401 · 403       |

Errores con el formato común: `{"error", "mensaje", "campos": [{"campo", "mensaje"}]}`.

## Documentos

| Documento                              | Contenido                                                             |
| -------------------------------------- | --------------------------------------------------------------------- |
| [DECISIONES.md](DECISIONES.md)         | Registro de decisiones, supuestos y horas                             |
| [INCIDENTE.md](INCIDENTE.md)           | Análisis del incidente de la pantalla de asesoras                     |
| [RIESGOS.md](RIESGOS.md)               | Riesgos técnicos con probabilidad, impacto, mitigación y verificación |
| [GUIA-EXTENSION.md](GUIA-EXTENSION.md) | Guía para agregar el retiro de una asesora                            |
