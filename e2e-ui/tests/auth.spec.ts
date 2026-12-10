import { PASSWORD } from '../support/api.ts';
import { expect, test } from '../support/fixtures.ts';

test('sends guests to login, returns them back and keeps customers out of admin', async ({
  page,
  actors,
}) => {
  const customer = await actors.customer('login');

  await page.goto('/cart');
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel('Email').fill(customer.email);
  await page.getByLabel('Пароль', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Увійти', exact: true }).click();

  await expect(page).toHaveURL(/\/cart$/);
  await expect(page.getByText('Кошик порожній')).toBeVisible();

  await page.goto('/admin');
  await expect(page.getByText('Немає доступу')).toBeVisible();
});

test('rejects a wrong password without signing in', async ({
  page,
  actors,
}) => {
  const customer = await actors.customer('bad-login');

  await page.goto('/login');
  await page.getByLabel('Email').fill(customer.email);
  await page.getByLabel('Пароль', { exact: true }).fill('WrongPassword1!');
  await page.getByRole('button', { name: 'Увійти', exact: true }).click();

  await expect(page.getByText('Невірний email або пароль.')).toBeVisible();
  await expect(page).toHaveURL(/\/login$/);
});
