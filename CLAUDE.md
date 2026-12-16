# CLAUDE.md

Reglas para trabajar en este repositorio (personas y asistentes de IA).
Prueba técnica de IAS (DS-FS-20261120-c6l0): corte vertical de la inscripción de asesoras de Aurora Catálogo.
Se evalúan el código, las pruebas, la historia de commits y los documentos de la raíz.

## Stack

- `apps/backend`: NestJS **11** (CommonJS) · Prisma 7 · PostgreSQL · Jest 30 · TypeScript 5.9
- `apps/frontend`: Vue 3.5 · PrimeVue **4.5** · TanStack Query 5 · Vitest 5 · Playwright · TypeScript 6
- pnpm workspaces. Comandos de una app: `pnpm --filter backend <script>` / `pnpm --filter frontend <script>`.

## Antes de cada commit

1. `pnpm verify` en verde. Si falla, no hay commit.
2. Un commit = un cambio lógico. Un cambio que toca back y front puede ir en un solo commit.
3. Mensaje **en inglés**, Conventional Commits, **sin atribución de IA** (nada de `Co-Authored-By: Claude`):
   ```
   fix(users): enforce email uniqueness with database constraint

   Refs: D-03, R-01
   ```
4. La documentación cambia en el mismo commit que el código que la motiva (ver la tabla de abajo).

## Corregir un bug (rojo → verde)

1. Documentar la investigación mientras avanza (hipótesis con evidencia real).
2. Commit `test(...)`: una prueba que reproduce el bug, marcada como "se espera que falle": `it.failing` (Jest), `it.fails` (Vitest) o `test.fail()` (Playwright). La suite queda en verde.
3. Commit `fix(...)`: el arreglo, y se quita la marca. La prueba pasa.

## Documentos obligatorios (en la raíz)

| Documento           | Se actualiza cuando…                                                                                                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DECISIONES.md`     | Se toma **cualquier** decisión (D-NN), con alternativas y consecuencias; también supuestos y lo que se deja fuera. Registra las horas de inicio, fin de la Parte 1 y fin |
| `RIESGOS.md`        | Se identifica un riesgo (R-NN): probabilidad, impacto, mitigación y cómo se verifica                                                                                     |
| `INCIDENTE.md`      | Análisis del incidente: hipótesis, líneas de evidencia, causa raíz, capa, corrección, prevención y medición                                                              |
| `GUIA-EXTENSION.md` | Cambia la estructura o los pasos para extender el corte                                                                                                                  |
| `README.md`         | Cambia cómo instalar, ejecutar o probar                                                                                                                                  |

`{{…}}` marca lo que falta llenar. Nunca inventar evidencia ni resultados.

## Reglas del backend

- Módulos de negocio con arquitectura hexagonal: `domain/` (reglas puras) · `application/` (casos de uso) · `infrastructure/` (Prisma) · `http/` (controladores y DTOs).
- `domain/` no importa NestJS, Prisma ni HTTP. Lo verifica ESLint.
- Errores con el formato del contrato: `{ error, mensaje, campos: [{ campo, mensaje }] }`.
- **La unicidad la garantiza la base de datos** (`@unique` + capturar `P2002`). Nunca "consultar si existe y luego insertar".
- Los controladores devuelven DTOs de respuesta (`UserResponseDto.from`), nunca entidades ni modelos de Prisma.
- Toda promesa lleva `await` (`no-floating-promises` activa).

## Reglas del frontend

- Datos del servidor con TanStack Query (claves en un solo lugar). Sin copiarlos a otro estado.
- Cada campo de formulario con `<label for>`, `aria-invalid` y el error asociado con `aria-describedby`.
- Colores solo con los tokens de `tokens.css` (`--color-*`). Nunca `v-html`.
- No cargar scripts de otros dominios (CDN): la CSP los bloquea (ADR-12). Si una librería lo necesita, se instala con pnpm.

## Reglas para asistentes de IA

- Verificar cada API contra la versión instalada (`node_modules`, documentación oficial). Varias dependencias tienen versiones mayores recientes.
- Paquetes `@nestjs/*` en versión 12 son solo ESM y rompen este backend: usar la línea compatible con Nest 11.
- Comandos destructivos sobre la base de datos (`prisma migrate reset`, `DROP`…): pedir confirmación explícita.
- Código en inglés; documentación en español.
