import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { login, mockListing } from './support/mock-api';

async function fill(page: Page) {
  await page.getByLabel('Número de documento').fill('1017654321');
  await page.getByLabel('Nombres').fill('Sara');
  await page.getByLabel('Apellidos').fill('Mejía Toro');
  await page.getByLabel('Fecha de nacimiento').fill('1995-06-10');
  await page.getByLabel('Celular').fill('3001234567');
  await page.getByLabel('Banco').selectOption('BANCOLOMBIA');
  await page.getByLabel('Tipo de cuenta').selectOption('AHORROS');
  await page.getByLabel('Número de cuenta').fill('12345678901');
  await page.getByLabel(/autoriza expresamente/).check();
}

test('si la señal se cae al enviar, nada se pierde y el reenvío no duplica (misma Idempotency-Key)', async ({
  page,
}) => {
  await mockListing(page, 0);
  const keys: string[] = [];
  let offline = true;
  await page.route(/\/api\/v1\/asesoras$/, (route) => {
    keys.push(route.request().headers()['idempotency-key'] ?? '');
    if (offline) return route.abort('internetdisconnected');
    return route.fulfill({
      status: 201,
      json: { codigo: 'A-0090019', estado: 'activa', categoria: 'Bronce' },
    });
  });
  await login(page, 'gerente052', '052');
  await fill(page);

  await page.getByRole('button', { name: 'Inscribir' }).click();
  await expect(page.getByRole('alert')).toContainText('Sin conexión');
  await page.reload(); // incluso tras recargar, el borrador sigue ahí
  await expect(page.getByLabel('Número de documento')).toHaveValue('1017654321');

  offline = false;
  await page.getByRole('button', { name: 'Inscribir' }).click();
  await expect(page.getByRole('status').first()).toContainText('Código A-0090019, estado activa');
  expect(new Set(keys).size).toBe(1);
});

test('el formulario no tiene violaciones de accesibilidad, ni con errores visibles', async ({
  page,
}) => {
  await mockListing(page, 3);
  await login(page, 'gerente052', '052');
  await page.getByRole('button', { name: 'Inscribir' }).click();
  await expect(page.getByLabel('Número de documento')).toBeFocused();

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});
