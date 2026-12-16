import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('la aplicación carga con CSP y sin violaciones de accesibilidad detectables', async ({
  page,
}) => {
  const response = await page.goto('/');

  expect(response?.headers()['content-security-policy']).toContain("script-src 'self'");
  await expect(page.getByRole('heading', { name: 'Asesoras de mi zona' })).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations).toEqual([]);
});
