import type { WebSocketRoute } from '@playwright/test';
import { buy, createAuction, createProduct, uniqueId } from '../support/api.ts';
import { expect, test } from '../support/fixtures.ts';
import { productStock } from '../support/locators.ts';

test('shows the remaining stock live while another customer buys', async ({
  page,
  actors,
}) => {
  const admin = await actors.admin();
  const seller = await actors.seller('live-stock');
  const product = await createProduct(seller, admin, {
    title: `Kettle ${uniqueId()}`,
    price: 80_000,
    stock: 5,
  });

  await page.goto(`/products/${product}`);
  await expect(productStock(page, 'Залишилось 5 шт.')).toBeVisible();

  await buy(await actors.customer('live-stock-buyer'), product, 2);

  await expect(productStock(page, 'Залишилось 3 шт.')).toBeVisible();
});

test('pushes a new bid to everyone watching the auction', async ({
  actors,
}) => {
  const admin = await actors.admin();
  const seller = await actors.seller('live-bid');
  const lot = await createAuction(seller, admin, {
    title: `Camera ${uniqueId()}`,
    startPrice: 100_000,
    bidStep: 5_000,
  });
  const [alice, bob] = await Promise.all([
    actors.customerInBrowser('bidder-a'),
    actors.customerInBrowser('bidder-b'),
  ]);
  await Promise.all([
    alice.page.goto(`/products/${lot}`),
    bob.page.goto(`/products/${lot}`),
  ]);
  await expect(bob.page.getByText('Ставок: 0')).toBeVisible();

  await alice.page.getByLabel('Ваша ставка, ₴').fill('1000');
  await alice.page.getByRole('button', { name: 'Зробити ставку' }).click();
  await expect(alice.page.getByText('Ваша ставка лідирує.')).toBeVisible();
  await expect(bob.page.getByText('Ставок: 1')).toBeVisible();

  await bob.page.getByLabel('Ваша ставка, ₴').fill('1050');
  await bob.page.getByRole('button', { name: 'Зробити ставку' }).click();
  await expect(bob.page.getByText('Ваша ставка лідирує.')).toBeVisible();
  await expect(alice.page.getByText('Ставок: 2')).toBeVisible();
  await expect(alice.page.getByText('Ваша ставка лідирує.')).toBeHidden();
});

test('resyncs the stock after the socket drops and reconnects', async ({
  page,
  actors,
}) => {
  const admin = await actors.admin();
  const seller = await actors.seller('resync');
  const product = await createProduct(seller, admin, {
    title: `Teapot ${uniqueId()}`,
    price: 60_000,
    stock: 5,
  });

  let online = true;
  let subscribed = false;
  const sockets: WebSocketRoute[] = [];
  await page.routeWebSocket(/\/socket\.io\//, (ws) => {
    const dropAfterHandshake = !online;
    if (online) sockets.push(ws);
    const server = ws.connectToServer();
    ws.onMessage((message) => server.send(message));
    server.onMessage((message) => {
      ws.send(message);
      if (typeof message !== 'string') return;
      if (dropAfterHandshake && message.startsWith('0')) void ws.close();
      if (message.includes('"room"')) subscribed = true;
    });
  });

  await page.goto(`/products/${product}`);
  await expect(productStock(page, 'Залишилось 5 шт.')).toBeVisible();
  await expect
    .poll(() => subscribed, {
      message: 'the page never subscribed to the product room',
    })
    .toBe(true);

  online = false;
  await Promise.all(sockets.splice(0).map((ws) => ws.close()));
  const banner = page
    .getByRole('status')
    .filter({ hasText: 'З’єднання втрачено' });
  await expect(banner).toBeVisible();

  await buy(await actors.customer('resync-buyer'), product, 2);
  await expect(productStock(page, 'Залишилось 5 шт.')).toBeVisible();

  online = true;
  await expect(banner).toBeHidden({ timeout: 20_000 });
  await expect(productStock(page, 'Залишилось 3 шт.')).toBeVisible();
});
