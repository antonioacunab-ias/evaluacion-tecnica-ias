<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';
import { useQueryClient } from '@tanstack/vue-query';
import Button from 'primevue/button';
import Message from 'primevue/message';
import { ApiError } from '@/shared/http';
import { asesorasApi, type RegistrationResult } from './asesoras.api';
import { clearDraft, loadDraft, newDraft, saveDraft } from './registration-draft';
import {
  ACCOUNT_TYPES,
  BANKS,
  DOCUMENT_TYPES,
  type FormErrors,
  SERVER_FIELD,
  toRequestBody,
  validateForm,
} from './registration-schema';
import { asesoraKeys } from './useAsesoras';

const props = defineProps<{ usuario: string; zonaId: string }>();
const emit = defineEmits<{ sessionInvalid: [] }>();
const queryClient = useQueryClient();

const draft = reactive(loadDraft(props.usuario));
const errors = ref<FormErrors>({});
const generalError = ref<string>();
const offline = ref(false);
const result = ref<RegistrationResult>();
const sending = ref(false);
/** Hubo un envío interrumpido por la red: si luego cambian los datos, es otra intención (clave nueva). */
const interrupted = ref(false);
const formRef = ref<HTMLFormElement>();

// Cada cambio se guarda: una caída de señal o una recarga no obligan a digitar de nuevo.
watch(draft, (value) => saveDraft(props.usuario, value), { deep: true });

// Si tras una caída la gerente corrige algún dato, ya no es el mismo envío: reusar la clave
// daría 409 IDEMPOTENCY_KEY_REUTILIZADA para siempre. Se genera una clave nueva.
watch(
  () => JSON.stringify(draft.form),
  () => {
    if (!interrupted.value) return;
    interrupted.value = false;
    draft.idempotencyKey = crypto.randomUUID();
  },
);

async function focusFirstInvalid(): Promise<void> {
  await nextTick();
  formRef.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}

async function submit(): Promise<void> {
  // Candado síncrono: un doble toque no envía dos veces.
  if (sending.value) return;
  generalError.value = undefined;
  result.value = undefined;

  const clientErrors = validateForm(draft.form);
  errors.value = clientErrors;
  if (Object.keys(clientErrors).length) return focusFirstInvalid();

  sending.value = true;
  try {
    const created = await asesorasApi.register(
      toRequestBody(draft.form, props.zonaId),
      draft.idempotencyKey,
    );
    offline.value = false;
    interrupted.value = false;
    result.value = created;
    clearDraft(props.usuario);
    Object.assign(draft, newDraft()); // la próxima inscripción es otra intención: clave nueva
    errors.value = {};
    await queryClient.invalidateQueries({ queryKey: asesoraKeys.zona(props.zonaId) });
  } catch (error) {
    handleError(error);
  } finally {
    sending.value = false;
  }
}

function handleError(error: unknown): void {
  if (!(error instanceof ApiError)) {
    generalError.value = 'No pudimos inscribir a la asesora.';
    return;
  }
  if (error.isNetworkError) {
    // Los datos siguen en el borrador; el reintento usa la MISMA clave (no duplica).
    offline.value = true;
    interrupted.value = true;
    return;
  }
  offline.value = false;
  if (error.status === 400 && error.campos.length) {
    errors.value = Object.fromEntries(
      error.campos
        .filter((c) => SERVER_FIELD[c.campo])
        .map((c) => [SERVER_FIELD[c.campo], c.mensaje]),
    );
    void focusFirstInvalid();
  } else if (error.code === 'VINCULACION_VIGENTE') {
    errors.value = {
      numeroDocumento: 'Esta persona ya tiene una vinculación activa o en pendiente de cartera.',
    };
    void focusFirstInvalid();
  } else if (error.code === 'SOLICITUD_EN_PROCESO') {
    generalError.value =
      'La inscripción anterior todavía se está procesando. Reintenta en unos segundos.';
  } else if (error.code === 'IDEMPOTENCY_KEY_REUTILIZADA') {
    // Los datos cambiaron después de un envío interrumpido: nueva intención, nueva clave.
    draft.idempotencyKey = crypto.randomUUID();
    generalError.value =
      'Los datos cambiaron después de un envío interrumpido. Revisa la lista: si la asesora ya aparece, no la inscribas de nuevo; si no, vuelve a enviar.';
  } else if (error.status === 401) {
    emit('sessionInvalid');
  } else if (error.status === 403) {
    // No se cierra la sesión: se perdería lo escrito. La gerente decide.
    generalError.value = `Tu usuario no corresponde a la zona ${props.zonaId}. Tus datos siguen guardados; cierra sesión e ingresa con la zona correcta.`;
  } else {
    generalError.value = `${error.mensaje}${error.requestId ? ` (código: ${error.requestId})` : ''}`;
  }
}

// Al volver la señal, se reintenta solo si quedó un envío pendiente por la caída.
const onOnline = () => {
  if (offline.value) void submit();
};
onMounted(() => window.addEventListener('online', onOnline));
onBeforeUnmount(() => window.removeEventListener('online', onOnline));

const ESTADO_LABEL = { activa: 'activa', pendiente_cartera: 'en pendiente de cartera' };
const OPTIONAL: (keyof FormErrors)[] = ['correo'];
const fieldProps = (field: keyof FormErrors) => ({
  required: !OPTIONAL.includes(field),
  'aria-required': !OPTIONAL.includes(field) ? ('true' as const) : undefined,
  'aria-invalid': errors.value[field] ? ('true' as const) : ('false' as const),
  'aria-describedby': errors.value[field] ? `reg-${field}-error` : undefined,
});
</script>

<template>
  <section class="card" aria-labelledby="reg-title">
    <h2 id="reg-title">Inscribir asesora</h2>

    <!-- Región siempre montada: los lectores de pantalla anuncian cuando cambia su contenido. -->
    <p role="status" class="success">
      <template v-if="result">
        Inscripción exitosa. Código <strong>{{ result.codigo }}</strong>, estado
        <strong>{{ ESTADO_LABEL[result.estado] }}</strong>, categoría {{ result.categoria }}.
      </template>
    </p>
    <div v-if="offline" role="alert" class="offline">
      <p>Sin conexión. Tus datos están guardados y se enviarán al volver la señal.</p>
      <Button label="Reintentar ahora" :loading="sending" @click="submit" />
    </div>
    <Message v-if="generalError" severity="error" :closable="false">{{ generalError }}</Message>

    <p class="hint">Todos los campos son obligatorios, salvo el correo.</p>
    <form ref="formRef" class="form" novalidate @submit.prevent="submit">
      <div class="grid">
        <div class="field">
          <label for="reg-tipoDocumento">Tipo de documento</label>
          <select
            id="reg-tipoDocumento"
            v-model="draft.form.tipoDocumento"
            v-bind="fieldProps('tipoDocumento')"
          >
            <option v-for="t in DOCUMENT_TYPES" :key="t" :value="t">{{ t }}</option>
          </select>
          <small v-if="errors.tipoDocumento" id="reg-tipoDocumento-error" class="error">{{
            errors.tipoDocumento
          }}</small>
        </div>
        <div class="field">
          <label for="reg-numeroDocumento">Número de documento</label>
          <input
            id="reg-numeroDocumento"
            v-model="draft.form.numeroDocumento"
            inputmode="numeric"
            autocomplete="off"
            v-bind="fieldProps('numeroDocumento')"
          />
          <small v-if="errors.numeroDocumento" id="reg-numeroDocumento-error" class="error">{{
            errors.numeroDocumento
          }}</small>
        </div>
        <div class="field">
          <label for="reg-nombres">Nombres</label>
          <input
            id="reg-nombres"
            v-model="draft.form.nombres"
            autocomplete="given-name"
            v-bind="fieldProps('nombres')"
          />
          <small v-if="errors.nombres" id="reg-nombres-error" class="error">{{
            errors.nombres
          }}</small>
        </div>
        <div class="field">
          <label for="reg-apellidos">Apellidos</label>
          <input
            id="reg-apellidos"
            v-model="draft.form.apellidos"
            autocomplete="family-name"
            v-bind="fieldProps('apellidos')"
          />
          <small v-if="errors.apellidos" id="reg-apellidos-error" class="error">{{
            errors.apellidos
          }}</small>
        </div>
        <div class="field">
          <label for="reg-fechaNacimiento">Fecha de nacimiento</label>
          <input
            id="reg-fechaNacimiento"
            v-model="draft.form.fechaNacimiento"
            type="date"
            v-bind="fieldProps('fechaNacimiento')"
          />
          <small v-if="errors.fechaNacimiento" id="reg-fechaNacimiento-error" class="error">{{
            errors.fechaNacimiento
          }}</small>
        </div>
        <div class="field">
          <label for="reg-celular">Celular</label>
          <input
            id="reg-celular"
            v-model="draft.form.celular"
            type="tel"
            inputmode="numeric"
            autocomplete="tel-national"
            v-bind="fieldProps('celular')"
          />
          <small v-if="errors.celular" id="reg-celular-error" class="error">{{
            errors.celular
          }}</small>
        </div>
        <div class="field">
          <label for="reg-correo">Correo (opcional)</label>
          <input
            id="reg-correo"
            v-model="draft.form.correo"
            type="email"
            autocomplete="email"
            v-bind="fieldProps('correo')"
          />
          <small v-if="errors.correo" id="reg-correo-error" class="error">{{
            errors.correo
          }}</small>
        </div>
      </div>

      <fieldset class="grid">
        <legend>Cuenta de pago</legend>
        <div class="field">
          <label for="reg-banco">Banco</label>
          <select id="reg-banco" v-model="draft.form.banco" v-bind="fieldProps('banco')">
            <option value="" disabled>Selecciona</option>
            <option v-for="b in BANKS" :key="b" :value="b">{{ b }}</option>
          </select>
          <small v-if="errors.banco" id="reg-banco-error" class="error">{{ errors.banco }}</small>
        </div>
        <div class="field">
          <label for="reg-tipoCuenta">Tipo de cuenta</label>
          <select
            id="reg-tipoCuenta"
            v-model="draft.form.tipoCuenta"
            v-bind="fieldProps('tipoCuenta')"
          >
            <option value="" disabled>Selecciona</option>
            <option v-for="t in ACCOUNT_TYPES" :key="t" :value="t">{{ t }}</option>
          </select>
          <small v-if="errors.tipoCuenta" id="reg-tipoCuenta-error" class="error">{{
            errors.tipoCuenta
          }}</small>
        </div>
        <div class="field">
          <label for="reg-numeroCuenta">Número de cuenta</label>
          <input
            id="reg-numeroCuenta"
            v-model="draft.form.numeroCuenta"
            inputmode="numeric"
            autocomplete="off"
            v-bind="fieldProps('numeroCuenta')"
          />
          <small v-if="errors.numeroCuenta" id="reg-numeroCuenta-error" class="error">{{
            errors.numeroCuenta
          }}</small>
        </div>
      </fieldset>

      <div class="field consent">
        <div class="check">
          <input
            id="reg-autoriza"
            v-model="draft.form.autorizaTratamientoDatos"
            type="checkbox"
            v-bind="fieldProps('autorizaTratamientoDatos')"
          />
          <label for="reg-autoriza"
            >La asesora autoriza expresamente el tratamiento de sus datos personales (Ley 1581 de
            2012).</label
          >
        </div>
        <small
          v-if="errors.autorizaTratamientoDatos"
          id="reg-autorizaTratamientoDatos-error"
          class="error"
          >{{ errors.autorizaTratamientoDatos }}</small
        >
      </div>

      <Button type="submit" label="Inscribir" :loading="sending" :disabled="sending" />
    </form>
  </section>
</template>

<style scoped>
.card {
  padding: var(--space-6);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
}
h2 {
  margin-top: 0;
  font-size: 1.1rem;
}
.form {
  display: grid;
  gap: var(--space-4);
}
/* Mobile-first: una columna; dos columnas en pantallas anchas (tabletas en horizontal). */
.grid {
  display: grid;
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  border: 0;
}
@media (min-width: 48rem) {
  .grid {
    grid-template-columns: 1fr 1fr;
  }
}
legend {
  font-weight: 600;
  margin-bottom: var(--space-2);
}
.field {
  display: grid;
  gap: var(--space-2);
}
input:not([type='checkbox']),
select {
  min-height: 2.75rem;
  padding: var(--space-2);
  font: inherit;
  border: 1px solid var(--color-text-muted);
  border-radius: var(--radius);
}
/*
 * Flecha propia para los <select>: la nativa queda pegada al borde. Se dibuja con dos gradientes
 * en currentColor (toma el color del texto: respeta el tema) y se reserva espacio a la derecha.
 * Sigue siendo un <select> nativo: teclado y lector de pantalla no cambian.
 */
select {
  appearance: none;
  padding-right: 2.5rem;
  color: var(--color-text);
  background-color: var(--color-surface);
  background-image:
    linear-gradient(45deg, transparent 50%, currentColor 50%),
    linear-gradient(135deg, currentColor 50%, transparent 50%);
  background-position:
    right 1.1rem center,
    right 0.75rem center;
  background-size: 0.35rem 0.35rem;
  background-repeat: no-repeat;
}
input[aria-invalid='true'],
select[aria-invalid='true'] {
  border-color: var(--color-danger);
}
.check {
  display: flex;
  gap: var(--space-2);
  align-items: flex-start;
}
.check input {
  width: 1.5rem;
  height: 1.5rem;
}
.error {
  color: var(--color-danger);
}
.success {
  font-weight: 600;
}
.success:empty {
  display: none;
}
.hint {
  margin-top: 0;
  color: var(--color-text-muted);
}
.offline {
  padding: var(--space-4);
  border: 1px solid var(--color-danger);
  border-radius: var(--radius);
}
</style>
