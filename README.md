# Aurora Catálogo — Inscripción de asesoras

Corte vertical de la inscripción de asesoras: el servicio que inscribe y lista las asesoras de una zona, y la pantalla _Asesoras de mi zona_ con la que la gerente las consulta e inscribe.

| Parte           | Stack                                                       |
| --------------- | ----------------------------------------------------------- |
| `apps/backend`  | NestJS 11 · Prisma 7 · PostgreSQL 17 · Jest                 |
| `apps/frontend` | Vue 3.5 · PrimeVue 4 · TanStack Query · Vitest · Playwright |

## Instalar y ejecutar

Requisitos: Node 24 o superior, pnpm 11 y Docker.

```bash
pnpm install
cp apps/backend/.env.example apps/backend/.env
pnpm db:up                                   # PostgreSQL en Docker
pnpm --filter backend db:migrate             # crea las tablas
pnpm dev                                     # app: http://localhost:5173 · API: http://localhost:3000/api/docs
```

## Probar (un solo comando)

```bash
pnpm verify      # lint, tipos y todas las pruebas (backend y frontend)
```

## Documentos

| Documento                              | Contenido                                                             |
| -------------------------------------- | --------------------------------------------------------------------- |
| [DECISIONES.md](DECISIONES.md)         | Registro de decisiones, supuestos y horas                             |
| [INCIDENTE.md](INCIDENTE.md)           | Análisis del incidente de la pantalla de asesoras                     |
| [RIESGOS.md](RIESGOS.md)               | Riesgos técnicos con probabilidad, impacto, mitigación y verificación |
| [GUIA-EXTENSION.md](GUIA-EXTENSION.md) | Guía para agregar el retiro de una asesora                            |
