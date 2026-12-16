# Registro de decisiones — DS-FS-20261120-c6l0

Inicio: 23:27:44 (15/12/2026) · Fin de la Parte 1: 00:14:28 (16/12/2026) · Fin: 01:12:14 (16/12/2026)

## Supuestos

| #    | Supuesto                                                                                                                                                   | Por qué lo asumí                                                                                                                                                   | Qué cambiaría si es falso                                                                                                         |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| S-01 | Un gateway o SSO corporativo ya autenticó a la gerente y propaga su usuario en la cabecera `X-Gerente`                                                     | El enunciado deja el mecanismo a mi criterio, no espera "integración con proveedores reales de autenticación" ni endpoints adicionales (no puedo agregar un login) | Validar en el backend un token firmado (JWT/OIDC) en lugar de confiar en la cabecera; el guard es el único punto a cambiar (R-04) |
| S-02 | La gerente conoce su código de zona y lo escribe al ingresar                                                                                               | El contrato exige `zonaId` en la URL y no hay un endpoint para consultar "mi zona"                                                                                 | Si existiera un endpoint de perfil o el token incluyera la zona, se tomaría de ahí                                                |
| S-03 | Una persona se identifica por **tipo + número de documento**                                                                                               | El glosario define el reingreso así                                                                                                                                | Si la identidad fuera solo el número, cambia el índice único (`documento_hash`)                                                   |
| S-04 | En un reingreso se actualizan los datos de contacto, la cuenta de pago y la autorización con los nuevos; se conservan código, categoría, saldo e historial | El glosario pide conservar código, categoría e historial; los datos de contacto y la cuenta pueden haber cambiado desde 2012                                       | Si se debieran conservar los datos antiguos, `rejoin` solo cambiaría zona y estado                                                |
| S-05 | Una inscripción nueva sin saldo queda `activa`; un reingreso con `saldo_pendiente > 0` queda `pendiente_cartera`                                           | Glosario                                                                                                                                                           | —                                                                                                                                 |
| S-06 | Los saldos son pesos colombianos enteros                                                                                                                   | El peso no usa decimales en la práctica y la semilla no tiene centavos                                                                                             | Cambiar a `Decimal`                                                                                                               |
| S-07 | Celular colombiano = 10 dígitos que empiezan por 3                                                                                                         | Formato de la numeración móvil colombiana y de la semilla                                                                                                          | Ajustar una expresión regular en cada capa                                                                                        |
| S-08 | La mayoría de edad se calcula con la fecha de **Colombia**, no la del servidor                                                                             | Las inscripciones son en Colombia; con UTC, una inscripción nocturna cambiaría de día                                                                              | —                                                                                                                                 |
| S-09 | El listado devuelve por defecto `activa,pendiente_cartera`, pero admite `retirada` si se pide                                                              | El contrato tiene el parámetro `estado`; la pantalla solo necesita las dos primeras                                                                                | Restringir los valores permitidos                                                                                                 |
| S-10 | `Idempotency-Key` es una cabecera **opcional**                                                                                                             | El contrato no la menciona; así no rompe a otros clientes                                                                                                          | Hacerla obligatoria en el POST                                                                                                    |
| S-11 | Las asesoras migradas (retiradas) no tienen cuenta ni autorización registrada; se piden al reingresar                                                      | La semilla no las incluye                                                                                                                                          | —                                                                                                                                 |

## Decisiones

### D-01 Stack: TypeScript con NestJS 11, Vue 3.5 y PostgreSQL

- **Tema:** stack
- **Contexto:** debe ser una tecnología de IAS, ejecutable localmente y que yo domine para construir y defender en 2 horas.
- **Alternativas consideradas:** (a) Java/Spring + Angular: robusto, pero más código ceremonial en 2 horas. (b) NestJS + React: válido, pero trabajo a diario con Vue. (c) MongoDB: no ofrece restricciones `UNIQUE` y transacciones tan naturales para el problema de duplicados.
- **Decisión:** NestJS 11 + Prisma 7 + PostgreSQL 17 en el backend; Vue 3.5 + PrimeVue 4 + TanStack Query en el frontend.
- **Por qué:** es mi stack diario, y PostgreSQL resuelve en la base la unicidad y la concurrencia, que son el centro del problema.
- **Consecuencias y trade-offs:** un solo lenguaje en las dos capas; dependo de PostgreSQL para algunas garantías (índice único, secuencia).
- **Dónde se ve:** `apps/backend`, `apps/frontend`, `docker-compose.yml`.

### D-02 NestJS 11 (no 12) con Jest

- **Tema:** stack
- **Contexto:** NestJS 12 es solo ESM y su plantilla trae Vitest; con ESM, Jest todavía es experimental.
- **Alternativas consideradas:** (a) NestJS 12 + Vitest: lo más nuevo, pero cambia el runner y los asistentes de IA conocen peor sus APIs (R-14). (b) NestJS 11 + Jest: estable, mantenido (11.2.12 publicado en noviembre de 2026) y conocido.
- **Decisión:** NestJS 11 en CommonJS con Jest 30; Prisma 7 con `moduleFormat = "cjs"`.
- **Por qué:** minimiza el riesgo en una prueba con tiempo limitado.
- **Consecuencias y trade-offs:** las e2e corren con `--experimental-vm-modules`, porque el cliente de Prisma 7 usa `import()`.
- **Dónde se ve:** `apps/backend/package.json`, `prisma/schema.prisma`.

### D-03 Monorepo ligero con pnpm workspaces

- **Tema:** proceso
- **Contexto:** la entrega es un solo repositorio con backend, frontend y documentos.
- **Alternativas consideradas:** (a) dos repositorios: más independientes, pero la documentación y la entrega quedan partidas. (b) Nx/Turborepo: caché y grafo de tareas, innecesarios para dos apps.
- **Decisión:** `apps/backend` + `apps/frontend` con pnpm workspaces, sin orquestadores.
- **Por qué:** un solo `pnpm verify` y commits que cuentan una funcionalidad completa.
- **Consecuencias y trade-offs:** las dos apps usan sistemas de módulos distintos (CJS/ESM), así que no comparten código: las reglas se duplican (D-21).
- **Dónde se ve:** `pnpm-workspace.yaml`, `package.json`.

### D-04 Arquitectura hexagonal en el módulo de asesoras

- **Tema:** arquitectura
- **Contexto:** el equipo extenderá el corte (retiro, etc.) y las reglas deben probarse sin base de datos.
- **Alternativas consideradas:** (a) servicio estándar de Nest que usa Prisma directamente: menos archivos, pero mezcla reglas, ORM y HTTP, y las pruebas necesitan simular Prisma. (b) Hexagonal: `domain/` puro, puertos y adaptadores.
- **Decisión:** `domain/` (entidad `Asesora`, reglas, errores, puerto `AsesoraRepository` como clase abstracta) → `application/` (casos de uso) → `infrastructure/` (Prisma, doble en memoria) → `http/`.
- **Por qué:** las reglas del negocio (documento, edad, reingreso) son lo más valioso y se prueban en milisegundos; cambiar de ORM solo toca `infrastructure/`.
- **Consecuencias y trade-offs:** más archivos y mapeo entre fila y entidad. ESLint prohíbe que `domain/` importe NestJS o Prisma.
- **Dónde se ve:** `apps/backend/src/modules/asesoras/`, `eslint.config.mjs`.

### D-05 `Zona` como entidad de referencia, sin módulo propio

- **Tema:** diseño
- **Contexto:** `Zona` es una de las dos entidades, pero el enunciado no pide endpoints de zonas y prohíbe agregar más.
- **Alternativas consideradas:** (a) módulo `zonas` con su puerto y repositorio: estructura vacía sin casos de uso. (b) Entidad en el esquema, consultada por el guard: sin código vacío y fácil de convertir en módulo si aparecen casos de uso.
- **Decisión:** `Zona` existe en el esquema (con `usuarioGerente` único) y la consulta `GerenteGuard`.
- **Por qué:** no hay reglas de negocio de zonas que proteger.
- **Consecuencias y trade-offs:** si se gestionaran zonas (crear, reasignar gerentes), se crea su módulo. No guardo `asesoras_activas` ni `registros_totales`: son conteos derivados.
- **Dónde se ve:** `schema.prisma`, `common/gerente/gerente.guard.ts`.

### D-06 La gerente se identifica con la cabecera `X-Gerente`

- **Tema:** seguridad
- **Contexto:** "la gerente se identifica en cada petición; el mecanismo lo defines tú", sin proveedores reales ni endpoints extra.
- **Alternativas consideradas:** (a) token firmado emitido por un login propio: exige un endpoint que el enunciado no permite. (b) Deducir la gerente de la zona: no identifica a nadie. (c) Cabecera propagada por un gateway (S-01).
- **Decisión:** `GerenteGuard` lee `X-Gerente` y resuelve su zona. Sin cabecera o con una gerente desconocida → **401**.
- **Por qué:** cumple el contrato y concentra la autenticación en un solo punto reemplazable.
- **Consecuencias y trade-offs:** la cabecera se puede falsificar si la API se expone sin el gateway (R-04, aceptado para la prueba).
- **Dónde se ve:** `common/gerente/gerente.guard.ts`.

### D-07 La zona se verifica antes que los datos (403 antes que 400)

- **Tema:** seguridad
- **Contexto:** una petición puede tener a la vez una zona ajena y datos inválidos.
- **Alternativas consideradas:** (a) validar los datos primero: le revela reglas de validación a quien no tiene permiso. (b) Autorizar primero: no filtra información; a cambio, el usuario ve un error a la vez.
- **Decisión:** el caso de uso compara `zonaId` con la zona de la gerente **antes** de validar.
- **Por qué:** quien no tiene permiso no debe obtener información adicional.
- **Consecuencias y trade-offs:** (+) no se filtran reglas ni datos a quien no tiene permiso; (−) una gerente que se equivoca de zona y de datos a la vez ve primero el 403 y luego los errores de validación.
- **Dónde se ve:** `register-asesora.use-case.ts`, prueba "verifica la zona ANTES que los datos" (`register-asesora.use-case.spec.ts`).

### D-08 La unicidad de la persona la garantiza la base de datos

- **Tema:** datos
- **Contexto:** varias tabletas pueden inscribir a la misma persona a la vez. "Consultar si existe y luego insertar" deja una ventana en la que ambas pasan y se crean duplicados.
- **Alternativas consideradas:** (a) consulta previa en el código: no es segura con concurrencia. (b) Bloqueo en memoria: no funciona con varias instancias. (c) Transacción `SERIALIZABLE`: correcta, pero más costosa y con reintentos. (d) `UNIQUE` en la base.
- **Decisión:** `UNIQUE (documento_hash)`, donde `documento_hash` = HMAC de `tipo:número` (D-12). La violación (`P2002`) se traduce a `ActiveMembershipExists` → **409**.
- **Por qué:** la base es el único punto que decide sin carreras, y funciona con cualquier número de instancias.
- **Consecuencias y trade-offs:** el adaptador traduce errores técnicos al dominio.
- **Dónde se ve:** `schema.prisma`, `prisma-asesora.repository.ts`, E2E "10 inscripciones simultáneas…".

### D-09 El código de asesora lo asigna una secuencia de PostgreSQL

- **Tema:** datos
- **Contexto:** el código es `A-` + 7 dígitos, único y asignado en la primera inscripción.
- **Alternativas consideradas:** (a) `MAX(codigo)+1` en el código: dos inscripciones simultáneas obtendrían el mismo. (b) UUID: no cumple el formato. (c) Secuencia de la base.
- **Decisión:** `asesora_codigo_seq`, que empieza en 90019 (después del último código de la semilla), como valor por defecto de la columna.
- **Por qué:** es atómica y no tiene carreras.
- **Consecuencias y trade-offs:** puede haber huecos en la numeración (una inserción fallida consume un número); es aceptable para un código.
- **Dónde se ve:** migración `zonas_y_asesoras`.

### D-10 El reingreso usa una escritura condicional

- **Tema:** patrón
- **Contexto:** dos gerentes podrían reingresar a la misma retirada a la vez.
- **Alternativas consideradas:** (a) leer y actualizar sin condición: ambas "ganan". (b) Bloqueo pesimista (`SELECT … FOR UPDATE`): correcto, pero retiene bloqueos. (c) `UPDATE … WHERE estado = 'retirada'` revisando cuántas filas cambió: una sola sentencia atómica, sin bloqueos; quien pierde recibe 409.
- **Decisión:** (c). Si no actualiza ninguna fila → 409.
- **Por qué:** es atómico y no retiene bloqueos.
- **Consecuencias y trade-offs:** (+) atómico y sin bloqueos retenidos; el reingreso **no escribe saldo ni categoría** (los gestionan otros procesos), así no pisa cambios hechos entre la lectura y la escritura; (−) quien pierde la carrera recibe 409. El estado (`activa` o `pendiente_cartera`) se calcula con el saldo leído; calcularlo en SQL eliminaría esa ventana. El reingreso borra `fecha_retiro`, así que el historial de retiros necesitaría su propia tabla.
- **Dónde se ve:** `saveRejoin` en `prisma-asesora.repository.ts`, E2E "10 reingresos simultáneos".

### D-11 Reintentos seguros con `Idempotency-Key`

- **Tema:** patrón
- **Contexto:** "una caída al enviar no puede duplicar una inscripción". Si la respuesta se pierde y la tableta reenvía, el `UNIQUE` evita el duplicado, pero la gerente vería un 409 falso.
- **Alternativas consideradas:** (a) solo el `UNIQUE`: no duplica, pero confunde. (b) Deshabilitar el botón: no cubre reintentos de red. (c) `@nestjs/idempotency`: dependencia nueva para algo que se resuelve en unas 100 líneas explicables.
- **Decisión:** un interceptor propio. La clave se registra **antes** de ejecutar (su PK deja pasar una sola de dos peticiones simultáneas). Un reenvío con el mismo cuerpo devuelve el 201 original; con otro cuerpo, 409. Si la operación falla, la clave se libera. Se guarda un **HMAC** del cuerpo, no el cuerpo, porque contiene documento y cuenta.
- **Por qué:** el reintento es seguro y transparente para la gerente.
- **Consecuencias y trade-offs:** una tabla más (`claves_idempotencia`). Las claves vencen a las 24 h y una clave huérfana (`PROCESANDO` de hace más de 1 minuto, por una caída del proceso) se reclama con una escritura condicional. Falta una purga periódica (R-16). Completar la clave no ocurre en la misma transacción que la inscripción: si esa escritura fallara, el reintento recibiría 409 `VINCULACION_VIGENTE` (dato correcto, pero sin el código).
- **Dónde se ve:** `common/idempotency/idempotency.interceptor.ts`, E2E de idempotencia.

### D-12 Documento cifrado con _blind index_; cuenta cifrada y nunca devuelta

- **Tema:** seguridad
- **Contexto:** "la cuenta se almacena protegida y ninguna respuesta la devuelve"; el documento es igual de sensible, pero se necesita para detectar duplicados y reingresos.
- **Alternativas consideradas:** (a) solo el cifrado en reposo del motor: no protege frente a accesos a la base. (b) Hash simple del documento: un documento de 6 a 10 dígitos se rompe por fuerza bruta. (c) Cifrar todos los datos personales: nombres y apellidos cifrados no se pueden ordenar ni paginar en SQL. (d) AES-256-GCM + HMAC.
- **Decisión:**
  - **Documento:** cifrado con AES-256-GCM, más un HMAC-SHA256 con clave secreta para buscar y para el `UNIQUE`.
  - **Cuenta:** banco, tipo y número cifrados **en una sola columna**. Nunca se descifra en este sistema, porque la consulta el área de pagos.
  - Las claves vienen del entorno; la app no arranca sin ellas.
- **Por qué:** una filtración de la base no expone ni el documento ni la cuenta, y la búsqueda sigue siendo O(1) por índice.
- **Consecuencias y trade-offs:** la rotación de claves exige reprocesar datos (R-07). Nombres, celular y fecha de nacimiento quedan en claro, protegidos por el control de acceso a la base.
- **Dónde se ve:** `infrastructure/crypto/data-protection.ts`, `prisma-asesora.repository.ts`.

### D-13 Autorización de datos: `true` literal y fecha de servidor como prueba

- **Tema:** datos
- **Contexto:** Ley 1581: la autorización debe ser expresa, y la empresa debe poder demostrar cuándo se otorgó.
- **Alternativas consideradas:** (a) aceptar cualquier valor "verdadero" (`"true"`, `1`): no es una acción expresa. (b) Usar la fecha que envía el cliente: la tableta puede tener la hora mal. (c) `true` literal y hora del servidor: demostrable y difícil de falsear.
- **Decisión:** solo se acepta `autorizaTratamientoDatos === true`. Se guarda `autorizacion_datos_en` con la hora del servidor. En la UI es un checkbox explícito, sin marcar por defecto.
- **Por qué:** es una prueba auditable del consentimiento.
- **Consecuencias y trade-offs:** (+) consentimiento demostrable con hora confiable; (−) un cliente que envíe `"true"` como texto recibe 400 (es intencional).
- **Dónde se ve:** `registration-rules.ts`, `RegistrationForm.vue`.

### D-14 Reglas de inscripción en el dominio; el DTO solo valida la forma

- **Tema:** diseño
- **Contexto:** "el servidor es la autoridad"; el formulario necesita todos los errores a la vez, junto a cada campo.
- **Alternativas consideradas:** (a) todas las reglas con decoradores de class-validator: mezcla negocio con HTTP. (b) Reglas en una función de dominio que devuelve todos los errores.
- **Decisión:** `validateRegistration` aplica las reglas del glosario y devuelve `[{campo, mensaje}]`. El DTO solo valida tipos y longitudes máximas y rechaza campos no declarados (`forbidNonWhitelisted`).
- **Por qué:** una sola fuente de verdad de las reglas, probada sin HTTP, y en el formato que exige el contrato.
- **Consecuencias y trade-offs:** (+) una sola fuente de verdad y todos los errores a la vez; (−) los mensajes de forma del DTO (class-validator) salen en inglés, aunque la interfaz nunca los provoca.
- **Dónde se ve:** `domain/registration-rules.ts`, `http/registration.dto.ts`.

### D-15 Formato de error común del contrato

- **Tema:** diseño
- **Contexto:** el contrato fija `{"error", "mensaje", "campos"}`.
- **Alternativas consideradas:** (a) el formato por defecto de NestJS: no cumple el contrato. (b) Problem Details (RFC 9457): es estándar, pero el contrato es otro.
- **Decisión:**
  - un filtro global traduce los errores de dominio (por su categoría) y los de HTTP a ese formato;
  - los errores de validación llevan sus `campos`;
  - un error inesperado responde 500 sin detalles; el stack va solo al log.
- **Por qué:** cumple el contrato con un solo punto de traducción.
- **Consecuencias y trade-offs:** los códigos (`DATOS_INVALIDOS`, `VINCULACION_VIGENTE`…) están en español, como los estados: forman parte de la API.
- **Dónde se ve:** `common/http-exception.filter.ts`, `configure-app.ts`.

### D-16 Listado: paginación en el servidor, 5 campos, celular enmascarado e índice compuesto

- **Tema:** rendimiento
- **Contexto:** el incidente (INCIDENTE.md) y el requisito de p95 ≤ 300 ms y ≤ 100 KB con 38.912 registros.
- **Alternativas consideradas:** (a) paginación por cursor: costo constante en páginas profundas, pero el contrato fija `pagina`, `tamano` y `total`. (b) Devolver todo y paginar en el cliente: es justamente la causa del incidente. (c) Paginación por número, con límite y filtro.
- **Decisión:**
  - `pagina` y `tamano` (50 por defecto, **100 como máximo**);
  - estados `activa,pendiente_cartera` por defecto;
  - solo los 5 campos del contrato, con `select` en la consulta y el celular enmascarado;
  - índice `(zona_id, estado, apellidos, nombres, codigo)` y orden estable por apellidos, nombres y código.
- **Por qué:** cumple el contrato y el requisito con mucho margen. Medido en proceso, sin red ni TLS: **p95 de 5,4–16,8 ms y 13,9 KiB** por página de 100 (INCIDENTE.md §6).
- **Consecuencias y trade-offs:** `OFFSET` se degrada en páginas muy profundas (R-09). Se hacen dos consultas (página y conteo).
- **Dónde se ve:** `list-asesoras.*`, `listByZona`, `test/listing-performance.e2e-spec.ts`.

### D-17 Datos de volumen generados en Node, idempotentes

- **Tema:** datos
- **Contexto:** hay que generar la zona 117 hasta 38.912 registros (2.140 activas, 37 en pendiente de cartera, el resto retiradas). El documento debe ir cifrado y con su HMAC.
- **Alternativas consideradas:** (a) `generate_series` en SQL: es más rápido, pero el HMAC con la clave de la app exigiría pgcrypto y compartir la clave con la base. (b) Script en Node con `createMany` por lotes.
- **Decisión:** (b). El script cuenta lo que ya existe y solo inserta lo que falta; reparte nombres y categorías (60 % Bronce, 30 % Plata, 10 % Oro).
- **Por qué:** usa la misma protección de datos que la app; tarda unos 6 s.
- **Consecuencias y trade-offs:** (+) datos realistas y protegidos igual que en producción; (−) es más lento que SQL puro (~6 s para 38.910 filas), aceptable para un script de preparación.
- **Dónde se ve:** `src/scripts/seed-zone-117-volume.ts` (`pnpm --filter backend db:volume`).

### D-18 Frontend: la zona se pide en la pantalla de entrada

- **Tema:** diseño
- **Contexto:** la API necesita `zonaId` y no hay un endpoint de perfil (S-02).
- **Alternativas consideradas:** (a) deducirla del usuario (`gerente117` → 117): **frágil**, porque depende de una convención de nombres. (b) Pedirla al ingresar y que la API la valide.
- **Decisión:** (b). Si no corresponde, la API responde 403: el listado ofrece volver a ingresar y el formulario muestra el aviso **sin cerrar la sesión ni borrar lo escrito**. Solo un 401 cierra la sesión.
- **Por qué:** no depende de convenciones, y la autoridad sigue siendo el servidor.
- **Consecuencias y trade-offs:** un dato más que escribir al ingresar.
- **Dónde se ve:** `features/session/LoginView.vue`, `AsesorasList.vue`.

### D-19 Sesión en `sessionStorage`; cerrar sesión borra todo

- **Tema:** seguridad
- **Contexto:** "cerrar sesión deja la tableta lista para la siguiente gerente" y la política sobre datos en dispositivos compartidos.
- **Alternativas consideradas:** (a) `localStorage`: sobrevive al cierre de la pestaña. (b) Solo memoria: una recarga sacaría a la gerente en plena reunión. (c) `sessionStorage`.
- **Decisión:** (c). Cerrar sesión borra todo lo que tiene el prefijo `aurora:` en `sessionStorage` y `localStorage`, vacía la caché de TanStack Query y quita la cabecera.
- **Por qué:** equilibra una recarga accidental con no dejar rastro.
- **Consecuencias y trade-offs:** si no se cierra sesión ni la pestaña, los datos siguen allí (R-05). Falta el cierre por inactividad.
- **Dónde se ve:** `features/session/session.ts`, E2E "cerrar sesión deja la tableta lista".

### D-20 Borrador completo, incluida la cuenta, en `sessionStorage`

- **Tema:** seguridad
- **Contexto:** "si la señal se cae, lo escrito no se pierde", frente a "el documento o la cuenta no pueden quedar en un dispositivo compartido después de cerrar sesión".
- **Alternativas consideradas:** (a) no guardar el documento ni la cuenta: más estricto, pero obliga a reescribirlos, que es lo que el enunciado quiere evitar. (b) Guardar todo y borrarlo al cerrar sesión y al inscribir con éxito.
- **Decisión:** (b). El borrador se guarda con cada cambio (incluida la `Idempotency-Key`) y se borra al tener éxito y al cerrar sesión.
- **Por qué:** la regla prohíbe que queden **después de cerrar sesión**; durante la sesión, perder lo escrito es el problema que se quiere resolver.
- **Consecuencias y trade-offs:** el riesgo residual es una pestaña abierta sin cerrar sesión (R-05). Mitigaciones futuras: cifrar el borrador con una clave en memoria y cerrar la sesión por inactividad.
- **Dónde se ve:** `registration-draft.ts`.

### D-21 Las reglas se duplican en el cliente, como espejo del servidor

- **Tema:** diseño
- **Contexto:** "validación coherente en cliente y servidor".
- **Alternativas consideradas:** (a) paquete compartido: el backend es CJS y el frontend ESM, así que cuesta configuración. (b) zod en el cliente: otra forma de escribir las mismas reglas, más difícil de comparar línea a línea. (c) Una función espejo, con pruebas que usan los mismos casos.
- **Decisión:** (c). `registration-schema.ts` replica `registration-rules.ts`. Los errores 400 del servidor se muestran igual en cada campo.
- **Por qué:** coherencia verificable sin infraestructura extra; el servidor sigue siendo la autoridad.
- **Consecuencias y trade-offs:** las reglas están duplicadas (R-10). Si crecen, conviene un paquete compartido o un esquema generado desde OpenAPI.
- **Dónde se ve:** `features/asesoras/registration-schema.ts`.

### D-22 Reintento sin conexión: misma clave, botón y evento `online`

- **Tema:** patrón
- **Contexto:** conexión intermitente en municipios pequeños.
- **Alternativas consideradas:** (a) PWA con service worker y cola de envíos: abre la app sin red, pero añade mucha complejidad y casos de conflicto. (b) Reintento manual y automático al volver la señal, con la misma clave.
- **Decisión:** (b). Mensaje "Sin conexión. Tus datos están guardados…", botón **Reintentar ahora** y reintento automático con el evento `online`. Las mutaciones no se reintentan solas en segundo plano.
- **Por qué:** cubre el requisito con poco código, sin duplicar gracias a D-11. Si tras una caída la gerente **corrige** un dato, se genera una clave nueva (ya es otra intención); cada 409 se distingue por su código (`VINCULACION_VIGENTE`, `SOLICITUD_EN_PROCESO`, `IDEMPOTENCY_KEY_REUTILIZADA`).
- **Consecuencias y trade-offs:** la app no **abre** sin red; si la gerente ya la tiene abierta, sí sigue funcionando.
- **Dónde se ve:** `RegistrationForm.vue`, E2E "si la señal se cae al enviar…".

### D-23 TanStack Query para los datos del servidor

- **Tema:** diseño
- **Contexto:** la lista se pagina, se refresca tras inscribir y debe cancelar respuestas viejas.
- **Alternativas consideradas:** (a) `fetch` en `ref` o Pinia: hay que reimplementar caché, cancelación e invalidación. (b) TanStack Query.
- **Decisión:** (b), con claves centralizadas (`asesoraKeys`), `keepPreviousData`, `AbortSignal` e invalidación tras inscribir. Skeleton mientras carga.
- **Por qué:** maneja la concurrencia del cliente y mejora el rendimiento percibido.
- **Consecuencias y trade-offs:** una dependencia más.
- **Dónde se ve:** `useAsesoras.ts`, `AsesorasList.vue`.

### D-24 PrimeVue 4.5 y controles HTML nativos en el formulario

- **Tema:** diseño
- **Contexto:** no hay sistema de diseño propio (no se espera alta fidelidad) y se exige WCAG 2.2 AA en Chrome, Edge y Firefox.
- **Alternativas consideradas:** (a) PrimeVue 5: exige una licencia comercial para una empresa del tamaño de IAS. (b) Componentes propios: es tiempo que no hay. (c) PrimeVue 4.5 (MIT) para botones y mensajes, y elementos nativos (`table`, `select`, `input`, `fieldset`) donde la semántica importa.
- **Decisión:** (c).
- **Por qué:** los controles nativos tienen la mejor accesibilidad y compatibilidad; PrimeVue aporta estilo sin licencia.
- **Consecuencias y trade-offs:** la CSP necesita estilos inline, porque PrimeVue los inyecta (R-15).
- **Dónde se ve:** `RegistrationForm.vue`, `AsesorasList.vue`, `theme.ts`.

### D-25 CSP y cabeceras de seguridad

- **Tema:** seguridad
- **Contexto:** datos personales en tabletas compartidas; protección contra XSS.
- **Alternativas consideradas:** (a) solo el escape de Vue. (b) Escape de Vue + CSP + `helmet` + prohibir `v-html` por lint.
- **Decisión:** (b). `script-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`.
- **Por qué:** defensa en capas.
- **Consecuencias y trade-offs:** `style-src 'unsafe-inline'` (R-15). En producción, el servidor web debe enviar la misma política.
- **Dónde se ve:** `apps/frontend/vite.config.ts`, `apps/backend/src/configure-app.ts`.

### D-26 Estrategia de pruebas

- **Tema:** pruebas
- **Contexto:** "las pruebas cubren cada regla con las personas de la sección 4.1 y casos borde", más una verificación de rendimiento y otra de accesibilidad.
- **Alternativas consideradas:** (a) solo e2e: lentas y poco precisas. (b) Solo unitarias: no prueban la concurrencia real. (c) Pirámide.
- **Decisión:**
  - **Unitarias:** dominio al 100 % de cobertura (umbral en Jest) y casos de uso con un repositorio en memoria.
  - **E2E del backend contra PostgreSQL real:** concurrencia, idempotencia, 401, 403 y 409, con las personas de la semilla.
  - **Rendimiento** con el volumen de la zona 117.
  - **Frontend:** componentes con Testing Library y e2e con Playwright (API simulada) en Chromium (motor de Chrome) y Firefox, y Edge en CI, con **axe** (WCAG 2.2 AA).
- **Por qué:** cada regla se prueba en el nivel más barato que la cubre.
- **Consecuencias y trade-offs:** ver "Qué probé y qué no".
- **Dónde se ve:** `*.spec.ts`, `apps/backend/test/`, `apps/frontend/e2e/`.

### D-27 Un log por petición con `x-request-id`

- **Tema:** operación
- **Contexto:** diagnosticar exige evidencia; el incidente se analizó con logs similares.
- **Alternativas consideradas:** (a) solo los logs de Nest. (b) Un middleware que asigna un id, lo devuelve en una cabecera y escribe método, ruta, estado y duración. (c) Trazas distribuidas (OpenTelemetry).
- **Decisión:** (b).
- **Por qué:** da trazabilidad con poco código y sin datos personales en el log.
- **Consecuencias y trade-offs:** los logs internos de una función no llevan el id (requeriría `AsyncLocalStorage`).
- **Dónde se ve:** `common/request-logging.middleware.ts`.

### D-28 Identificadores en inglés, salvo las entidades y el contrato

- **Tema:** proceso
- **Contexto:** consistencia del código frente a fidelidad al dominio del enunciado.
- **Alternativas consideradas:** (a) todo en español. (b) Todo en inglés, traduciendo también el contrato: rompería el contrato. (c) Inglés en el código; español en entidades, campos, valores y códigos de la API.
- **Decisión:** (c). Por ejemplo: `RegisterAsesoraUseCase`, `validateRegistration`, `findByDocument`.
- **Por qué:** es la convención del equipo y respeta el contrato.
- **Consecuencias y trade-offs:** —
- **Dónde se ve:** commit `refactor: use English identifiers outside the domain contract`.

### D-29 Cadena de suministro de dependencias

- **Tema:** seguridad
- **Contexto:** `pnpm audit` detectó GHSA-7589-6fvf-x4pw (ReDoS) en `effect`, que llega por Prisma.
- **Alternativas consideradas:** (a) ignorarla: es alta. (b) Esperar a que Prisma la actualice. (c) Forzar con `overrides` la versión corregida.
- **Decisión:** (c). Además, `allowBuilds` limita qué paquetes ejecutan scripts al instalar; el lockfile está congelado y hay `pnpm audit` en CI.
- **Por qué:** cierra la vulnerabilidad hoy y queda trazada.
- **Consecuencias y trade-offs:** el override se retira cuando Prisma actualice.
- **Dónde se ve:** `pnpm-workspace.yaml`, `.github/workflows/ci.yml`.

### D-30 Commits pequeños directamente en `main`

- **Tema:** proceso
- **Contexto:** "la historia de commits se revisa".
- **Alternativas consideradas:** (a) ramas y pull requests: correcto en equipo, pero sin valor para una persona en 2 horas. (b) Commits atómicos en `main`, en inglés, con `pnpm verify` en verde antes de cada uno.
- **Decisión:** (b).
- **Por qué:** el historial cuenta la solución paso a paso.
- **Consecuencias y trade-offs:** no hay revisión por pares.
- **Dónde se ve:** `git log`.

### D-31 No hacer: tabletas nuevas, gzip ni búsqueda en el cliente

- **Tema:** rendimiento
- **Contexto:** soluciones que se ven en los registros del incidente (L26, L27, L23).
- **Alternativas consideradas:** (a) comprar tabletas de 6 GB. (b) Habilitar gzip en el proxy. (c) Buscar en el cliente. (d) Corregir el contrato (D-16).
- **Decisión:** (d) y nada más.
- **Por qué:** (a) y (b) tratan el síntoma, y (b) revierte una decisión de seguridad. (c) exige descargar la zona completa, que es la causa del incidente.
- **Consecuencias y trade-offs:** la búsqueda queda para un filtro del servidor ("Si tuviera más tiempo").
- **Dónde se ve:** INCIDENTE.md.

### D-32 Configuración validada al arrancar (fail fast)

- **Tema:** operación
- **Contexto:** la app necesita la URL de la base y dos claves de 32 bytes; una configuración incompleta podría arrancar y fallar más tarde o cifrar con claves débiles.
- **Alternativas consideradas:** (a) leer `process.env` donde se necesite: los errores aparecen tarde, en producción. (b) Validar con zod al arrancar: un solo lugar, mensajes claros y tipos inferidos.
- **Decisión:** (b). Sin `DATABASE_URL` o con claves de tamaño incorrecto, la app no arranca.
- **Por qué:** es mejor fallar al desplegar que a mitad de una inscripción.
- **Consecuencias y trade-offs:** (+) configuración tipada; (−) una dependencia (zod) en el backend.
- **Dónde se ve:** `config/env.schema.ts`, `env.schema.spec.ts`.

### D-33 Cabeceras de seguridad (helmet) y documentación interactiva (Swagger)

- **Tema:** seguridad
- **Contexto:** la API maneja datos personales y el equipo la extenderá.
- **Alternativas consideradas:** (a) configurar cada cabecera a mano: es fácil olvidar alguna. (b) `helmet`: aplica un conjunto estándar en una línea. Para la documentación: (a) solo el README; (b) Swagger generado desde los DTO, siempre sincronizado con el código.
- **Decisión:** `helmet` en `configure-app.ts` y Swagger en `/api/docs`.
- **Por qué:** seguridad por defecto, y un contrato navegable para quien extienda el corte.
- **Consecuencias y trade-offs:** (+) poco código; (−) Swagger debería deshabilitarse o protegerse en producción.
- **Dónde se ve:** `configure-app.ts`.

### D-34 401 cuando falta la gerente o no se reconoce (no está en el contrato)

- **Tema:** seguridad
- **Contexto:** el contrato define 400, 403 y 409, pero no qué pasa si no hay identificación.
- **Alternativas consideradas:** (a) 403: mezcla "no sé quién eres" con "no puedes ver esta zona". (b) 401: distingue la autenticación de la autorización, que es la semántica estándar de HTTP.
- **Decisión:** (b). Error `NO_AUTENTICADO`, con el mismo formato común.
- **Por qué:** el cliente sabe que debe volver a ingresar (401) o que pidió una zona ajena (403).
- **Consecuencias y trade-offs:** (+) semántica clara; (−) un código de respuesta que el contrato no lista, documentado aquí y en Swagger.
- **Dónde se ve:** `gerente.guard.ts`, `AsesorasList.vue`.

## Qué probé, qué no y por qué

| Probé                                                                                                                   | Cómo                                                                        |
| ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Cada regla de inscripción (documento por tipo, edad con bordes, celular, correo, cuenta, autorización)                  | Unitarias del dominio (100 % de cobertura) y unitarias espejo en el cliente |
| Inscripción nueva, reingreso con y sin saldo, 409, 401, 403, 400 y campos no declarados, con las personas de la semilla | E2E contra PostgreSQL                                                       |
| Concurrencia: 10 inscripciones y 10 reingresos simultáneos                                                              | E2E contra PostgreSQL                                                       |
| Idempotencia: reenvío, otra carga con la misma clave y liberación de la clave ante un error                             | E2E del backend; e2e del frontend con caída, recarga y reintento            |
| **Rendimiento del listado** con 38.912 registros                                                                        | `listing-performance.e2e-spec.ts` (p95 ≤ 300 ms, ≤ 100 KB)                  |
| **Accesibilidad automática** de la entrada, el listado y el formulario (incluso con errores visibles)                   | axe con Playwright (WCAG 2.2 AA) en Chrome y Firefox                        |
| Cerrar sesión sin dejar datos en el navegador                                                                           | E2E del frontend                                                            |
| Datos sensibles: cifrado, alteración detectada y listado sin documento ni cuenta                                        | Unitarias y e2e                                                             |

| No probé                                                                                 | Por qué                                                                                                                                       |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Edge en local                                                                            | Requiere instalarlo con permisos de administrador; el CI lo instala y lo ejecuta                                                              |
| Accesibilidad manual (lector de pantalla, zoom al 200 %, recorrido completo con teclado) | Por tiempo. axe detecta solo una parte de los problemas; los formularios usan controles nativos con su `<label>` y el foco va al primer error |
| Carga real con muchas tabletas simultáneas (k6)                                          | Por tiempo. La prueba de rendimiento mide la latencia por petición, no la capacidad                                                           |
| E2E del frontend contra el backend real en CI                                            | Se verificó a mano (inscripción idempotente a través del proxy); en CI se usa una API simulada                                                |
| Rotación de claves de cifrado                                                            | Fuera de alcance (R-07)                                                                                                                       |

## Lo que dejé fuera y por qué

- **Autenticación real (JWT/SSO):** el enunciado no la espera ni permite endpoints extra (S-01, R-04).
- **Búsqueda en el listado:** no está en el contrato. Hacerla en el cliente repetiría el incidente.
- **PWA y service worker:** la app abierta ya tolera las caídas (D-22).
- **Retiro de una asesora:** está documentado en GUIA-EXTENSION.md, como pide el enunciado.
- **Despliegue e imágenes Docker de producción:** el enunciado no espera despliegue.

## Si tuviera más tiempo

1. Autenticación con un token firmado validado en el backend y cierre de sesión por inactividad (R-04, R-05).
2. Filtro de búsqueda **en el servidor** (por apellidos, con índice) en lugar de en el cliente.
3. Cifrar el borrador con una clave que solo viva en memoria.
4. Limpieza programada de las claves de idempotencia vencidas.
5. Paquete compartido de reglas, o esquema generado desde OpenAPI, para no duplicar validaciones.
6. Pruebas manuales de accesibilidad (NVDA/TalkBack, zoom) y pruebas de carga con k6.
7. Procedimiento de rotación de claves (R-07).
