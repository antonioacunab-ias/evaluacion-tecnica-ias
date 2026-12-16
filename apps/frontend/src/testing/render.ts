import { render } from '@testing-library/vue';
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query';
import PrimeVue from 'primevue/config';

/** Monta un componente con lo mismo que main.ts (PrimeVue y TanStack Query, sin reintentos). */
export function renderWithProviders(
  component: unknown,
  options: Parameters<typeof render>[1] = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(component, {
    ...options,
    global: {
      plugins: [
        [VueQueryPlugin, { queryClient }],
        [PrimeVue, { theme: 'none' }],
      ],
    },
  });
}
