import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { login, mockListing } from './support/mock-api';

test('lista paginada: una página a la vez, navegable y sin violaciones de accesibilidad', async ({
  page,
}) => {
  await mockListing(page, 120);
  await login(page);

  await expect(page.getByRole('row')).toHaveCount(51); // encabezado + 50 filas
  await expect(page.getByRole('status')).toHaveText('Página 1 de 3 · 120 asesoras');
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('status')).toHaveText('Página 2 de 3 · 120 asesoras');

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});
