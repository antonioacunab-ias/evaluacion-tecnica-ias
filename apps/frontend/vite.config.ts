import { fileURLToPath, URL } from 'node:url';
import { configDefaults, defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

/**
 * Política de seguridad de contenido (CSP): el navegador solo ejecuta scripts de este mismo
 * sitio, así que un XSS no puede cargar código externo. En producción, el servidor web que
 * sirva la app debe enviar la misma cabecera.
 */
function securityHeaders(dev: boolean): Record<string, string> {
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    // PrimeVue inyecta sus estilos en tiempo de ejecución: requiere estilos inline (riesgo R-09).
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    // En desarrollo, la recarga en caliente de Vite usa WebSocket.
    dev ? "connect-src 'self' ws:" : "connect-src 'self'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
  return { 'Content-Security-Policy': csp, 'X-Content-Type-Options': 'nosniff' };
}

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    port: 5173,
    strictPort: true,
    headers: securityHeaders(true),
    // El navegador ve un solo origen: /api se reenvía al backend.
    proxy: { '/api': 'http://localhost:3000' },
  },
  preview: { headers: securityHeaders(false) },
  // Vitest reutiliza esta misma configuración (alias, plugin de Vue).
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/testing/setup.ts'],
    include: ['src/**/*.spec.ts'],
    exclude: [...configDefaults.exclude, 'e2e/**'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,vue}'],
      exclude: ['src/**/*.spec.ts', 'src/testing/**', 'src/main.ts'],
      reporter: ['text-summary', 'html'],
      // 90 % en la lógica (cliente HTTP); componentes y tema se reportan sin umbral.
      thresholds: {
        'src/shared/http.ts': { lines: 90, functions: 90, branches: 90, statements: 90 },
      },
    },
  },
});
