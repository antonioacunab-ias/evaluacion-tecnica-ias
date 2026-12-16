import { createApp } from 'vue';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import PrimeVue from 'primevue/config';

import '@/shared/styles/tokens.css';
import { AppPreset } from '@/shared/styles/theme';
import { createSessionStore, SESSION_STORE } from '@/features/session/session';
import App from './App.vue';

const queryClient = new QueryClient({
  // Las mutaciones no se reintentan solas: el reintento de una inscripción es explícito y lleva
  // la misma Idempotency-Key.
  defaultOptions: { queries: { staleTime: 30_000 }, mutations: { retry: false } },
});

createApp(App)
  .use(VueQueryPlugin, { queryClient })
  .use(PrimeVue, { theme: { preset: AppPreset, options: { darkModeSelector: 'none' } } })
  .provide(SESSION_STORE, createSessionStore(queryClient))
  .mount('#app');
