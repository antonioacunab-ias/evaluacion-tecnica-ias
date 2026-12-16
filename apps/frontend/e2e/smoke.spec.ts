import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('la entrada carga con CSP y sin violaciones de accesibilidad detectables', async ({
  page,
}) => {
  const response = await page.goto('/');

  expect(response?.headers()['content-security-policy']).toContain("script-src 'self'");
  await expect(page.getByRole('heading', { name: 'Ingresar' })).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});

test('cerrar sesión deja la tableta lista para la siguiente gerente', async ({ page }) => {
  await page.route(/\/api\//, (route) =>
    route.fulfill({ json: { items: [], pagina: 1, tamano: 50, total: 0 } }),
  );
  await page.goto('/');
  await page.getByLabel('Usuario').fill('gerente117');
  await page.getByLabel('Zona').fill('117');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByText('gerente117 · Zona 117')).toBeVisible();

  await page.getByRole('button', { name: 'Cerrar sesión' }).click();

  await expect(page.getByRole('heading', { name: 'Ingresar' })).toBeVisible();
  const stored = await page.evaluate(() => [
    ...Object.keys(sessionStorage),
    ...Object.keys(localStorage),
  ]);
  expect(stored.filter((k) => k.startsWith('aurora:'))).toEqual([]);
});
