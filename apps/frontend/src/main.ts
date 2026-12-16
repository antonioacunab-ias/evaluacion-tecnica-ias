import { createApp } from 'vue';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import PrimeVue from 'primevue/config';

import '@/shared/styles/tokens.css';
import { AppPreset } from '@/shared/styles/theme';
import App from './App.vue';

const queryClient = new QueryClient({
  // Las mutaciones no se reintentan solas: crear dos veces podría duplicar.
  defaultOptions: { queries: { staleTime: 30_000 }, mutations: { retry: false } },
});

createApp(App)
  .use(VueQueryPlugin, { queryClient })
  .use(PrimeVue, { theme: { preset: AppPreset, options: { darkModeSelector: 'none' } } })
  .mount('#app');
