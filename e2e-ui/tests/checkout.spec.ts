import { createProduct, productStock, uniqueId } from '../support/api.ts';
import { expect, test } from '../support/fixtures.ts';

test('splits one checkout into seller orders and takes stock from both sellers', async ({
  actors,
}) => {
  const admin = await actors.admin();
  const [alpha, beta] = await Promise.all([
    actors.seller('split-a'),
    actors.seller('split-b'),
  ]);
  const tag = uniqueId();
  const [lamp, novel] = await Promise.all([
    createProduct(alpha, admin, {
      title: `Lamp ${tag}`,
      price: 120_000,
      stock: 5,
    }),
    createProduct(beta, admin, {
      title: `Novel ${tag}`,
      price: 45_000,
      stock: 3,
    }),
  ]);
  const { page } = await actors.customerInBrowser('split');

  await page.goto(`/products/${lamp}`);
  await page.getByRole('button', { name: 'Збільшити кількість' }).click();
  await page.getByRole('button', { name: 'Додати в кошик' }).click();
  await expect(page.getByText('У кошику: 2 шт.')).toBeVisible();

  await page.goto(`/products/${novel}`);
  await page.getByRole('button', { name: 'Додати в кошик' }).click();
  await expect(page.getByText('У кошику: 1 шт.')).toBeVisible();

  await page.goto('/cart');
  await expect(
    page.getByRole('region', { name: alpha.storeName }),
  ).toContainText(`Lamp ${tag}`);
  await expect(
    page.getByRole('region', { name: beta.storeName }),
  ).toContainText(`Novel ${tag}`);
  await expect(
    page.getByText('Замовлення буде розділене на 2 частини'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Оформити замовлення' }).click();
  await expect(
    page.getByRole('heading', { name: 'Замовлення оформлено' }),
  ).toBeVisible();
  await expect(page.getByText('Його розділено між продавцями')).toBeVisible();

  await page.getByRole('link', { name: 'Переглянути замовлення' }).click();
  await expect(
    page.getByRole('region', { name: alpha.storeName }),
  ).toContainText(`Lamp ${tag}`);
  await expect(
    page.getByRole('region', { name: beta.storeName }),
  ).toContainText(`Novel ${tag}`);

  expect(await productStock(page.request, lamp)).toBe(3);
  expect(await productStock(page.request, novel)).toBe(2);
});
