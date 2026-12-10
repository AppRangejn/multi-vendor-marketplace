import {
  buy,
  createProduct,
  uniqueId,
  waitForOrderStatus,
} from '../support/api.ts';
import { expect, test } from '../support/fixtures.ts';

test('shows the customer each status the seller sets, without a reload', async ({
  actors,
}) => {
  const admin = await actors.admin();
  const seller = await actors.sellerInBrowser('status-seller');
  const product = await createProduct(seller.session, admin, {
    title: `Blender ${uniqueId()}`,
    price: 210_000,
    stock: 2,
  });
  const customer = await actors.customerInBrowser('status-buyer');
  const placed = await buy(customer.session, product, 1);
  const order = await waitForOrderStatus(customer.session, placed.id, 'NEW');

  await customer.page.goto(`/account/orders/${order.id}`);
  const subOrder = customer.page.getByRole('region', {
    name: seller.session.storeName,
  });
  await expect(subOrder).toContainText('Нове');

  await seller.page.goto(`/seller/orders/${order.sellerOrders[0].id}`);
  await seller.page.getByRole('button', { name: 'Взяти в роботу' }).click();
  await expect(subOrder).toContainText('Комплектується');

  await seller.page.getByRole('button', { name: 'Відправлено' }).click();
  await expect(subOrder).toContainText('Відправлено');
});
