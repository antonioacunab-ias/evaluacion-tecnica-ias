# Incidente: la pantalla de asesoras deja de responder en algunas zonas

**Reporte:** desde el cierre de la campaña 19 (31/10/2026), la pantalla de asesoras dejó de responder en algunas zonas; en otras funciona bien. La gerente de la zona 117 reporta que la tableta se congela.
**Evidencia:** los 30 registros del 3/11/2026 de la sección 4.1 (se citan como **L01…L30**).

## 1. Resumen

El endpoint `GET /api/asesoras?zona=` devuelve **todas** las asesoras de la zona, de cualquier estado, sin paginar y con 27 campos por fila. La migración de octubre cargó las retiradas desde 2012, y la zona 117 pasó a 38.912 registros, aunque solo 2.140 están activas. Esa respuesta de 19,1 MB:

- tarda unos 7 s en serializarse en el servidor;
- tarda 8 s en descargarse;
- tarda 6,3 s en parsearse en la tableta;
- y 23,4 s en renderizarse, hasta agotar la memoria del navegador.

Los reintentos llevan el heap del servidor al 92 %, lo que **también degrada a otras zonas**.

**Causa raíz:** el diseño del contrato y del servidor (no pagina, no filtra por estado y devuelve campos de más). El cliente es donde el problema **se manifiesta** (pinta todas las filas), pero no donde se origina.

## 2. Hipótesis y cómo se confirmaron o descartaron

| #   | Hipótesis                                                                                | Líneas                                                                                                                                                                                                                                                                                                                       | Resultado                                                                                                                                                                              |
| --- | ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H1  | La base de datos o un índice son lentos                                                  | **L18**: `Index Scan using ix_asesora_zona … actual_ms=168`. **L06**: `db_ms=176` frente a `serialize_ms=6840` y `total_ms=7212`                                                                                                                                                                                             | ❌ **Descartada.** La consulta usa el índice y es solo el 2 % del tiempo. El 95 % es serialización                                                                                     |
| H2  | Un despliegue reciente rompió el módulo                                                  | **L01**: `deploy version=4.12.0 (módulo de asesoras sin cambios desde 2026-08-30)`                                                                                                                                                                                                                                           | ❌ **Descartada.** El código no cambió; cambiaron los **datos**                                                                                                                        |
| H3  | La consulta lenta de reportes satura la base                                             | **L05**: `slow query 2870 ms … /api/reportes/ganancias, user=analista07`                                                                                                                                                                                                                                                     | ❌ **Descartada como causa.** Es otro endpoint y otro usuario; la consulta de asesoras sigue en 168 ms (L18)                                                                           |
| H4  | Las tabletas no tienen memoria suficiente                                                | **L03/L19/L29**: la tableta PE-14 (zona 052) recibe 2.431 filas en 0,5–0,6 s y las pinta en ~1,9 s. **L11**: PE-03 agota 1,41 GB de 1,50 GB solo con la zona 117. **L26**: soporte propone tabletas de 6 GB                                                                                                                  | ❌ **Descartada como causa.** Las mismas tabletas funcionan con volúmenes normales. Más RAM solo aplazaría el fallo: la zona sigue creciendo y el servidor seguiría serializando 19 MB |
| H5  | La red o la falta de compresión                                                          | **L27**: `gzip deshabilitado para /api/* desde 2025-03`. **L08**: 19,1 MB en 8,1 s                                                                                                                                                                                                                                           | ⚠️ **Factor que agrava, no causa.** La zona 052 también va sin gzip (1,19 MB, L02) y funciona. Comprimir no resuelve el parseo ni el renderizado de 38.912 filas                       |
| H6  | **El volumen de la zona 117 creció con la migración y el endpoint lo devuelve completo** | **L06/L13/L14/L24**: `rows=38912 … bytes=19113472`. Tabla de zonas: 117 tiene `asesoras_activas=2140` y `registros_totales=38912`. Sección 2: en octubre se cargaron _todas las retiradas desde 2012_. **L22**: 27 campos por fila. **L09/L10/L11/L12/L17**: parseo de 6,3 s, renderizado de 23,4 s, 1,41 GB y Out of Memory | ✅ **Confirmada.** El 94,4 % de las filas devueltas son retiradas que la gerente no necesita                                                                                           |

**¿Por qué solo algunas zonas?** El impacto depende de cuántas retiradas históricas cargó la migración en cada zona:

| Zona | Registros | Respuesta | Comportamiento       |
| ---- | --------- | --------- | -------------------- |
| 052  | 2.431     | 1,19 MB   | Funciona (L02, L03)  |
| 204  | 1.206     | 0,59 MB   | Funciona (L04, L28)  |
| 117  | 38.912    | 19,1 MB   | Se congela (L06–L17) |

**¿Por qué "desde el cierre de la campaña 19"?** La migración fue en octubre. Con el cierre de campaña, las gerentes vuelven a usar la pantalla de forma intensiva en las reuniones de inscripción.

## 3. Cómo se propaga (cruza cliente y servidor)

1. **Servidor:** lee 38.912 filas en 176 ms y tarda **6.840 ms serializando** 19 MB (L06). El heap llega al 81 % (L07).
2. **Red:** 19,1 MB sin comprimir tardan 8,1 s en llegar (L08, L27).
3. **Cliente:** `JSON.parse` bloquea el hilo principal 6,3 s (L09). El renderizado de 38.912 filas bloquea 23,4 s (L10). La memoria llega a 1,41 de 1,50 GB (L11). La página no responde (L12) y Chrome termina con _Out of Memory_ (L17).
4. **Reintentos:** la gerente recarga y llegan **dos peticiones completas simultáneas**, una con `retry=1` (L13, L14). El heap del servidor sube al 92 % con una pausa de GC de 1,2 s (L15).
5. **Impacto en otras zonas:** con el heap todavía bajo presión tras la pausa de L15, la zona 052 pasa de unos 371 ms a **2.477 ms**, con `serialize_ms=2380` (L16), y la tableta PE-14 la recibe en 2,7 s en lugar de 0,6 s (L19). El resumen (L30) confirma la excepción de las 08:06:02.
6. **Variantes del mismo problema:** ordenar por apellidos sigue devolviendo 38.912 filas (L21). La búsqueda "zapata" se hace en el cliente sobre todo el conjunto (L23). Otra tableta, la PE-07, sufre lo mismo (L25).

## 4. Causa raíz y capa

> **Capa: servidor y contrato de la API.** `GET /api/asesoras?zona=` no limita el resultado: no pagina, no filtra por estado y devuelve 27 campos, entre ellos `numero_documento`, `cuenta_numero`, `direccion` y `saldo_pendiente` (L22). El crecimiento de datos de la migración, que el código no anticipó, lo convirtió en una respuesta de 19 MB.

**Factores contribuyentes:**

- **Cliente:** pinta todas las filas a la vez y busca en memoria.
- **Proxy:** sin compresión.
- **Recargas:** los reintentos duplican la carga.

**Hallazgo de seguridad asociado (L22):** el listado expone en cada tableta compartida datos que la política prohíbe dejar en el dispositivo: el documento y la **cuenta de pago**.

## 5. Corrección (cómo la aplica este corte)

| Problema                       | Corrección en el corte                                                                                 | Dónde se ve                                                           |
| ------------------------------ | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Sin paginación                 | `pagina` y `tamano` en el servidor; **máximo 100** por página (400 si se excede)                       | `list-asesoras.dto.ts`, `prisma-asesora.repository.ts` (`listByZona`) |
| Devuelve retiradas             | Por defecto solo `activa,pendiente_cartera`                                                            | `list-asesoras.use-case.ts` (`DEFAULT_ESTADOS`)                       |
| 27 campos, incluidos sensibles | **5 campos**, celular enmascarado; la consulta ni siquiera lee documento ni cuenta                     | `asesora-summary.ts`, `select` en `listByZona`                        |
| Orden y filtro en memoria      | Índice `(zona_id, estado, apellidos, nombres, codigo)`: la base filtra, ordena y pagina                | `schema.prisma`                                                       |
| Cliente pinta todo             | Una página a la vez, conservando la anterior mientras carga, y skeleton                                | `AsesorasList.vue`, `useAsesoras.ts`                                  |
| Búsqueda en el cliente         | No existe: si se necesita, debe ser un filtro del servidor (ver "Si tuviera más tiempo" en DECISIONES) | —                                                                     |
| Reintentos que duplican carga  | La consulta cancela la petición anterior con `AbortSignal` y las mutaciones no se reintentan solas     | `useAsesoras.ts`, `main.ts`                                           |

## 6. Medición del listado de este corte

> **Qué mide y qué no:** la prueba llama a la API **dentro del mismo proceso** (Nest + supertest) contra PostgreSQL real con el volumen completo: incluye guard, validación, consultas y serialización. **No** incluye red, TLS ni proxy. El tamaño es el del JSON del cuerpo, en KiB. Es una medición de la latencia del servidor por petición, no una prueba de carga.

Prueba automatizada `apps/backend/test/listing-performance.e2e-spec.ts`, con el **volumen completo de la zona 117** (38.912 registros generados por `seed-zone-117-volume.ts`). Hace 60 peticiones con `tamano=100` (el máximo permitido) a las páginas 1, 11 y 22.

| Métrica             | Sistema actual (zona 117) | Este corte                                                         | Límite (sección 6) |
| ------------------- | ------------------------- | ------------------------------------------------------------------ | ------------------ |
| p95 total           | 7.399 ms (L30)            | **5,4 ms – 16,8 ms** (dos corridas: base caliente / recién creada) | ≤ 300 ms           |
| Tamaño de respuesta | 19.113.472 B (L06)        | **13,9 KB** por página de 100                                      | ≤ 100 KB           |
| Filas por respuesta | 38.912                    | 100 como máximo                                                    | —                  |
| Campos por fila     | 27, con datos sensibles   | 5, celular enmascarado                                             | —                  |

La prueba **falla** si el p95 supera 300 ms o la respuesta supera 100 KB, y corre con `pnpm verify` y en el CI.

## 7. Prevención

1. **Rendimiento como prueba, no como esperanza:** la medición con volumen real corre en cada commit (CI). Un cambio que vuelva a devolver la zona completa rompe el build.
2. **Límites en el contrato:** `tamano` máximo validado en el servidor. Ningún endpoint de listado sin paginación.
3. **Contrato mínimo y probado:** una prueba e2e verifica que el listado **no** contiene documento, cuenta ni saldo.
4. **Migraciones de datos con revisión de impacto:** antes de cargar datos masivos, medir los endpoints afectados con el volumen nuevo.
5. **Alertas operativas:** alertar sobre el p95 por endpoint y sobre los bytes por respuesta. Ya se registra un log por petición con su duración y su `x-request-id`.
6. **No** tratar el síntoma: no comprar tabletas de 6 GB (L26) y no habilitar gzip como solución. Con respuestas de unos 14 KB no hace falta, y la decisión de seguridad del proxy (L27) se mantiene.
