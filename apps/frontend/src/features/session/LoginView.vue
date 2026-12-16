<script setup lang="ts">
import { nextTick, reactive, ref } from 'vue';
import Button from 'primevue/button';
import InputText from 'primevue/inputtext';
import type { Session } from './session';

const emit = defineEmits<{ login: [session: Session] }>();

const values = reactive({ usuario: '', zonaId: '' });
const errors = ref<Partial<Record<keyof Session, string>>>({});
const formRef = ref<HTMLFormElement>();

async function onSubmit(): Promise<void> {
  const next: Partial<Record<keyof Session, string>> = {};
  if (!values.usuario.trim()) next.usuario = 'Ingresa tu usuario';
  if (!/^\d{3}$/.test(values.zonaId.trim())) next.zonaId = 'La zona tiene 3 dígitos (ej. 117)';
  errors.value = next;
  if (Object.keys(next).length) {
    await nextTick();
    formRef.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    return;
  }
  emit('login', { usuario: values.usuario.trim(), zonaId: values.zonaId.trim() });
}
</script>

<template>
  <section class="card" aria-labelledby="login-title">
    <h2 id="login-title">Ingresar</h2>
    <form ref="formRef" class="form" novalidate @submit.prevent="onSubmit">
      <div class="field">
        <label for="login-usuario">Usuario</label>
        <InputText
          id="login-usuario"
          v-model="values.usuario"
          autocomplete="username"
          required
          aria-required="true"
          :aria-invalid="errors.usuario ? 'true' : 'false'"
          :aria-describedby="errors.usuario ? 'login-usuario-error' : undefined"
        />
        <small v-if="errors.usuario" id="login-usuario-error" class="error" role="alert">{{
          errors.usuario
        }}</small>
      </div>
      <div class="field">
        <label for="login-zona">Zona</label>
        <InputText
          id="login-zona"
          v-model="values.zonaId"
          inputmode="numeric"
          maxlength="3"
          required
          aria-required="true"
          :aria-invalid="errors.zonaId ? 'true' : 'false'"
          :aria-describedby="errors.zonaId ? 'login-zona-error' : undefined"
        />
        <small v-if="errors.zonaId" id="login-zona-error" class="error" role="alert">{{
          errors.zonaId
        }}</small>
      </div>
      <Button type="submit" label="Ingresar" />
    </form>
  </section>
</template>

<style scoped>
.card {
  max-width: 24rem;
  margin-inline: auto;
  padding: var(--space-6);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
}
h2 {
  margin-top: 0;
}
.form,
.field {
  display: grid;
  gap: var(--space-4);
}
.field {
  gap: var(--space-2);
}
.error {
  color: var(--color-danger);
}
</style>
