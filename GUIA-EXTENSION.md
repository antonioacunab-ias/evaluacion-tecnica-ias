# Guía de extensión: retiro de una asesora

Esta guía te lleva paso a paso para agregar el **retiro de una asesora**, el cambio a `retirada` con una **causal** y una **fecha**, en las dos capas y sin ayuda. Sigue el mismo camino que ya recorre la inscripción: copia su forma.

## 0. Antes de empezar

```bash
pnpm install
cp apps/backend/.env.example apps/backend/.env
pnpm --filter frontend exec playwright install chromium firefox
pnpm db:up && pnpm --filter backend db:migrate && pnpm --filter backend db:seed
pnpm verify        # debe estar en verde ANTES de que cambies nada
```

**Lee primero** (unos 15 minutos): `CLAUDE.md`, y el módulo `apps/backend/src/modules/asesoras/`, de adentro hacia afuera: `domain/` → `application/` → `infrastructure/` → `http/`.

## 1. Define el comportamiento antes del código

Escribe los criterios. Por ejemplo:

| Dado                                        | Cuando                               | Entonces                                                                                   |
| ------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------ |
| Una asesora `activa` de mi zona             | la retiro con causal y fecha válidas | queda `retirada`, con su causal y su fecha; **conserva** código, categoría y saldo         |
| Una asesora `pendiente_cartera`             | la retiro                            | queda `retirada` y el **saldo se conserva** (si reingresa, volverá a pendiente de cartera) |
| Una asesora ya `retirada`                   | la retiro                            | **409** `ASESORA_YA_RETIRADA`                                                              |
| Una asesora de **otra zona**                | la retiro                            | **403** `ZONA_NO_AUTORIZADA`                                                               |
| Una fecha futura o una causal desconocida   | la retiro                            | **400**, con los campos                                                                    |
| Dos retiros simultáneos de la misma asesora | se procesan                          | uno gana y el otro recibe 409                                                              |

**Decide y registra en `DECISIONES.md`:**

- la lista de **causales** (por ejemplo: `voluntaria`, `inactividad`, `cartera_vencida`, `fallecimiento`, `otra`), preferiblemente acordada con el negocio;
- si la fecha puede ser **anterior** a hoy (registrar un retiro ya ocurrido).

## 2. Backend

### 2.1 Base de datos (`apps/backend/prisma/schema.prisma`)

`fechaRetiro` ya existe. Agrega la causal:

```prisma
enum CausalRetiro {
  voluntaria
  inactividad
  cartera_vencida
  fallecimiento
  otra
}

model Asesora {
  // …
  causalRetiro CausalRetiro? @map("causal_retiro")
}
```

```bash
pnpm --filter backend exec prisma migrate dev --name causal_retiro
```

### 2.2 Dominio (`domain/`)

El dominio **no puede importar Prisma** (ESLint lo bloquea), así que declara la causal como tipo propio en `asesora.ts`:

```ts
export const CAUSALES_RETIRO = [
  'voluntaria',
  'inactividad',
  'cartera_vencida',
  'fallecimiento',
  'otra',
] as const;
export type CausalRetiro = (typeof CAUSALES_RETIRO)[number];
```

1. Agrega `causalRetiro: CausalRetiro | null` a `AsesoraProps`, y ponlo en `null` en `Asesora.register(...)`.
2. Agrega el método. **Las reglas viven aquí, no en el controlador**:

```ts
withdraw(causal: CausalRetiro, fecha: string, today: string): void {
  if (this.props.estado === 'retirada') throw new AsesoraAlreadyWithdrawn(); // 409
  if (fecha > today) throw new InvalidRegistration([{ campo: 'fecha', mensaje: 'La fecha no puede ser futura' }]);
  this.props = { ...this.props, estado: 'retirada', fechaRetiro: fecha, causalRetiro: causal };
  // código, categoría, saldo e historial se conservan: los necesita el reingreso
}
```

3. En `rejoin(...)`, además de `fechaRetiro: null`, pon **`causalRetiro: null`**: una asesora que reingresa ya no está retirada.
4. En `asesora.errors.ts`, crea `AsesoraAlreadyWithdrawn` (`kind: 'conflict'`, `code: 'ASESORA_YA_RETIRADA'`) y `AsesoraNotFound` (`kind: 'not_found'`, `code: 'ASESORA_NO_ENCONTRADA'`).
5. Pruebas en `asesora.spec.ts`: retiro desde `activa` y desde `pendiente_cartera` (el saldo se conserva), retiro de una ya retirada, fecha futura y reingreso que limpia la causal. **El dominio debe seguir al 100 % de cobertura.**

### 2.3 Puerto y adaptadores

En `asesora.repository.ts`:

```ts
abstract findByCodigo(codigo: string): Promise<Asesora | null>;
abstract saveWithdrawal(asesora: Asesora): Promise<void>;
```

En `prisma-asesora.repository.ts`:

- **`toDomain`** y **`toRow`**: agrega `causalRetiro` (en `toRow`, como `s.causalRetiro`; en `toDomain`, como `row.causalRetiro`).
- **`findByCodigo`**: la entidad necesita el documento en claro, así que descífralo:
  ```ts
  const row = await this.prisma.asesora.findUnique({ where: { codigo } });
  return row ? this.toDomain(row, this.protection.decrypt(row.documentoCifrado)) : null;
  ```
- **`saveWithdrawal`** hace una **escritura condicional**, igual que `saveRejoin`. Convierte la fecha a `Date`, como ya hace `toRow`:
  ```ts
  async saveWithdrawal(asesora: Asesora): Promise<void> {
    const s = asesora.snapshot;
    const { count } = await this.prisma.asesora.updateMany({
      where: { codigo: s.codigo as string, estado: { not: 'retirada' } },
      data: { estado: 'retirada', fechaRetiro: new Date(`${s.fechaRetiro}T00:00:00Z`), causalRetiro: s.causalRetiro },
    });
    if (count === 0) throw new AsesoraAlreadyWithdrawn(); // otra petición la retiró primero
  }
  ```
  **No** leas y luego escribas sin condición: dos retiros simultáneos se pisarían.
- En **`saveRejoin`**, agrega `causalRetiro: null` a los datos.
- Implementa los mismos métodos en `in-memory-asesora.repository.ts`, con el mismo contrato, para las pruebas unitarias.

### 2.4 Caso de uso (`application/withdraw-asesora.use-case.ts`)

```ts
@Injectable()
export class WithdrawAsesoraUseCase {
  constructor(private readonly asesoras: AsesoraRepository) {}

  async execute(
    codigo: string,
    gerente: Gerente,
    body: { causal: CausalRetiro; fecha: string },
    now = new Date(),
  ) {
    const asesora = await this.asesoras.findByCodigo(codigo);
    if (!asesora) throw new AsesoraNotFound(); // 404
    // Zona de la asesora (de la base), nunca una que envíe el cliente.
    if (asesora.snapshot.zonaId !== gerente.zonaId) throw new ForbiddenZone(); // 403
    asesora.withdraw(body.causal, body.fecha, todayInColombia(now));
    await this.asesoras.saveWithdrawal(asesora);
    return { codigo, estado: asesora.estado };
  }
}
```

**Regístralo** en `asesoras.module.ts`, dentro de `providers`. Pruebas unitarias con `InMemoryAsesoraRepository`, como en `register-asesora.use-case.spec.ts`.

### 2.5 HTTP

- **Endpoint sugerido:** `POST /api/v1/asesoras/{codigo}/retiro`, con cuerpo `{ "causal": "voluntaria", "fecha": "2026-12-20" }` y respuesta 200 `{ "codigo", "estado": "retirada" }`.
- **DTO** (`withdrawal.dto.ts`): valida solo la forma; las reglas van en el dominio.
- **En `asesoras.controller.ts`:** el controlador ya tiene `@UseGuards(GerenteGuard)`. Obtén la gerente con `@CurrentGerente() gerente: Gerente`, como en `create`. Agrega `@UseInterceptors(IdempotencyInterceptor)`, porque un reintento tras una caída no debe dar un 409 confuso. **Ojo:** hoy el interceptor guarda siempre el código 201 al repetir una respuesta; para este endpoint (200) hay que tomar el código del `@HttpCode` del handler.
- **E2E** (`test/withdrawal.e2e-spec.ts`): todos los criterios de la tabla del paso 1, incluido el de concurrencia (copia el de los "10 reingresos simultáneos" de `registration.e2e-spec.ts`).

> El listado ya excluye a las retiradas por defecto: después del retiro, la asesora **desaparece de la lista** sin cambiar nada más.

## 3. Frontend

1. **API** (`features/asesoras/asesoras.api.ts`): `withdraw(codigo, body, idempotencyKey)`, que envía `Idempotency-Key` igual que `register`.
2. **UI** (`AsesorasList.vue`): agrega una columna "Acciones" con un botón **Retirar** cuyo nombre accesible incluya a la asesora (`aria-label="Retirar a {{ nombreCompleto }}"`).
3. **Diálogo** (`WithdrawDialog.vue`): usa el `Dialog` de PrimeVue con:
   - un `<select>` de causal y un `<input type="date">` de fecha, cada uno con su `<label>`;
   - errores junto al campo (`aria-invalid` y `aria-describedby`), como en `RegistrationForm.vue`;
   - **foco** en el primer campo al abrir, y de vuelta al botón "Retirar" al cerrar (WCAG 2.4.3);
   - confirmación explícita: retirar afecta los beneficios de la asesora.
4. **Al confirmar:** `queryClient.invalidateQueries({ queryKey: asesoraKeys.zona(zonaId) })` refresca la lista. Si responde 409 ("ya estaba retirada"), explícalo y refresca igual.
5. **Pruebas:**
   - unitarias del diálogo: validación, foco y que emite los datos correctos;
   - e2e con el backend simulado (`e2e/support/mock-api.ts`): retirar y ver que desaparece de la lista;
   - **axe con el diálogo abierto**.

## 4. Antes de cada commit

- `pnpm verify` en verde.
- Commits pequeños, en inglés, en este orden:
  1. `feat(db): add retirement cause`
  2. `feat(asesoras): add withdrawal domain rules`
  3. `feat(asesoras): add withdrawal endpoint`
  4. `feat(web): add withdraw action`
- Actualiza `DECISIONES.md` (causales y fecha), `RIESGOS.md` (por ejemplo, retiros por error: ¿se pueden revertir?) y el README (el nuevo endpoint).

## 5. Errores comunes

| ❌                                               | ✅                                                               |
| ------------------------------------------------ | ---------------------------------------------------------------- |
| Validar la zona con un dato que envía el cliente | Comparar `asesora.zonaId` (de la base) con la zona de la gerente |
| `findUnique` y luego `update` sin condición      | `updateMany` con `estado: { not: 'retirada' }` y revisar `count` |
| Borrar el saldo o la categoría al retirar        | Conservarlos: el reingreso los necesita                          |
| Poner las reglas en el controlador               | Reglas en `domain/`, orquestación en `application/`              |
| Olvidar el doble en memoria                      | Mismo contrato en `in-memory-asesora.repository.ts`              |
