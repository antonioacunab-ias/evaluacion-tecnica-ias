<script setup lang="ts">
import { inject } from 'vue';
import Button from 'primevue/button';
import AsesorasList from '@/features/asesoras/AsesorasList.vue';
import RegistrationForm from '@/features/asesoras/RegistrationForm.vue';
import LoginView from '@/features/session/LoginView.vue';
import { SESSION_STORE, type SessionStore } from '@/features/session/session';

const store = inject(SESSION_STORE) as SessionStore;
</script>

<template>
  <header class="header">
    <h1>Asesoras de mi zona</h1>
    <div v-if="store.session.value" class="who">
      <span>{{ store.session.value.usuario }} · Zona {{ store.session.value.zonaId }}</span>
      <Button label="Cerrar sesión" severity="secondary" outlined @click="store.logout()" />
    </div>
  </header>
  <main class="main">
    <LoginView v-if="!store.session.value" @login="store.login" />
    <template v-else>
      <RegistrationForm
        :usuario="store.session.value.usuario"
        :zona-id="store.session.value.zonaId"
        @session-invalid="store.logout()"
      />
      <AsesorasList :zona-id="store.session.value.zonaId" @session-invalid="store.logout()" />
    </template>
  </main>
</template>

<style scoped>
.header {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-4);
  align-items: center;
  justify-content: space-between;
  padding: var(--space-4) var(--space-6);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}
h1 {
  margin: 0;
  font-size: 1.25rem;
}
.who {
  display: flex;
  gap: var(--space-4);
  align-items: center;
}
/* Mobile-first: una columna; en pantallas anchas, el ancho se limita para legibilidad. */
.main {
  display: grid;
  gap: var(--space-6);
  max-width: 60rem;
  margin-inline: auto;
  padding: var(--space-6) var(--space-4);
}
</style>
