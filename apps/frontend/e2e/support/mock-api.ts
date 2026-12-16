import type { Page, Route } from '@playwright/test';

/** Backend simulado para las e2e del frontend: deterministas y sin base de datos. */
export async function mockListing(page: Page, total = 120) {
  await page.route(/\/api\/v1\/zonas\/\d+\/asesoras/, (route: Route) => {
    const url = new URL(route.request().url());
    const pagina = Number(url.searchParams.get('pagina'));
    const items = Array.from(
      { length: Math.max(0, Math.min(50, total - (pagina - 1) * 50)) },
      (_, i) => ({
        codigo: `A-${String(pagina * 1000 + i).padStart(7, '0')}`,
        nombreCompleto: `Asesora ${pagina}-${i}`,
        celular: '•••••••098',
        estado: i % 10 === 0 ? 'pendiente_cartera' : 'activa',
        categoria: 'Bronce',
      }),
    );
    return route.fulfill({ json: { items, pagina, tamano: 50, total } });
  });
}

export async function login(page: Page, usuario = 'gerente117', zona = '117') {
  await page.goto('/');
  await page.getByLabel('Usuario').fill(usuario);
  await page.getByLabel('Zona').fill(zona);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}
