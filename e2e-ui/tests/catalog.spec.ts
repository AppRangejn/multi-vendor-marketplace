import { createProduct, uniqueId, waitForIndexed } from '../support/api.ts';
import { expect, test } from '../support/fixtures.ts';

test('searches the catalog and narrows results with facets', async ({
  page,
  actors,
}) => {
  const admin = await actors.admin();
  const [alpha, beta] = await Promise.all([
    actors.seller('catalog-a'),
    actors.seller('catalog-b'),
  ]);
  const tag = `zq${uniqueId()}`;
  const lamp = `Lamp ${tag}`;
  const novel = `Novel ${tag}`;
  await Promise.all([
    createProduct(alpha, admin, { title: lamp, price: 50_000, stock: 4 }),
    createProduct(beta, admin, { title: novel, price: 30_000, stock: 0 }),
  ]);
  await waitForIndexed(page.request, tag, 2);

  await page.goto('/');
  await page.getByLabel('Пошук товарів').fill(tag);
  await expect(page).toHaveURL(new RegExp(`[?&]q=${tag}`));

  const card = (title: string) => page.getByRole('heading', { name: title });
  await expect(card(lamp)).toBeVisible();
  await expect(card(novel)).toBeVisible();

  const inStock = page.getByRole('switch', { name: /Тільки в наявності/ });
  await inStock.click();
  await expect(inStock).toBeChecked();
  await expect(card(novel)).toBeHidden();
  await expect(card(lamp)).toBeVisible();
  await inStock.click();
  await expect(inStock).not.toBeChecked();
  await expect(card(novel)).toBeVisible();

  const betaFacet = page.getByRole('radio', {
    name: new RegExp(beta.storeName),
  });
  await betaFacet.click();
  await expect(betaFacet).toBeChecked();
  await expect(card(lamp)).toBeHidden();
  await expect(card(novel)).toBeVisible();
});
