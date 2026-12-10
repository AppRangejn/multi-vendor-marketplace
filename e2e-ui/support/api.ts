import { randomUUID } from 'node:crypto';
import {
  type APIRequestContext,
  type APIResponse,
  expect,
} from '@playwright/test';

export const PASSWORD = 'Password123!';
const API = '/api/v1';

export interface Session {
  id: string;
  email: string;
  name: string;
  token: string;
  request: APIRequestContext;
}

export interface Seller extends Session {
  storeName: string;
}

export interface OrderBody {
  id: string;
  status: string;
  totalAmount: number;
  sellerOrders: { id: string; sellerId: string; status: string }[];
}

export const uniqueId = (): string => randomUUID().slice(0, 8);

const auth = (session: Session) => ({
  Authorization: `Bearer ${session.token}`,
});

async function body<T>(response: APIResponse): Promise<T> {
  if (!response.ok()) {
    throw new Error(
      `${response.url()} -> ${response.status()}: ${await response.text()}`,
    );
  }
  return (await response.json()) as T;
}

export async function register(
  request: APIRequestContext,
  label: string,
): Promise<Session> {
  const email = `e2e-${label}-${uniqueId()}@example.com`;
  const name = `E2E ${label}`;
  const res = await body<{ accessToken: string; user: { id: string } }>(
    await request.post(`${API}/auth/register`, {
      data: { email, password: PASSWORD, name },
    }),
  );
  return { id: res.user.id, email, name, token: res.accessToken, request };
}

export async function login(
  request: APIRequestContext,
  email: string,
  password: string,
): Promise<Session> {
  const res = await body<{
    accessToken: string;
    user: { id: string; name: string };
  }>(await request.post(`${API}/auth/login`, { data: { email, password } }));
  return {
    id: res.user.id,
    email,
    name: res.user.name,
    token: res.accessToken,
    request,
  };
}

export async function refresh(session: Session): Promise<void> {
  const res = await body<{ accessToken: string }>(
    await session.request.post(`${API}/auth/refresh`),
  );
  session.token = res.accessToken;
}

export async function becomeSeller(
  session: Session,
  admin: Session,
): Promise<Seller> {
  const storeName = `E2E Store ${uniqueId()}`;
  await body(
    await session.request.post(`${API}/sellers/application`, {
      headers: auth(session),
      data: { storeName },
    }),
  );
  await body(
    await admin.request.post(
      `${API}/admin/sellers/applications/${session.id}/approve`,
      { headers: auth(admin) },
    ),
  );
  await refresh(session);
  return { ...session, storeName };
}

let categoryId: Promise<string> | undefined;

function anyCategory(request: APIRequestContext): Promise<string> {
  categoryId ??= request
    .get(`${API}/categories`)
    .then((res) => body<{ id: string }[]>(res))
    .then((tree) => {
      if (tree.length === 0) throw new Error('No categories: run the seed');
      return tree[0].id;
    });
  return categoryId;
}

async function publish(
  seller: Seller,
  admin: Session,
  data: object,
): Promise<string> {
  const product = await body<{ id: string }>(
    await seller.request.post(`${API}/seller/products`, {
      headers: auth(seller),
      data: { categoryId: await anyCategory(seller.request), ...data },
    }),
  );
  await body(
    await seller.request.post(`${API}/seller/products/${product.id}/submit`, {
      headers: auth(seller),
    }),
  );
  await body(
    await admin.request.post(`${API}/admin/products/${product.id}/approve`, {
      headers: auth(admin),
    }),
  );
  return product.id;
}

export function createProduct(
  seller: Seller,
  admin: Session,
  product: { title: string; price: number; stock: number },
): Promise<string> {
  return publish(seller, admin, {
    type: 'FIXED_PRICE',
    description: 'Created by the Playwright suite.',
    ...product,
  });
}

export function createAuction(
  seller: Seller,
  admin: Session,
  auction: { title: string; startPrice: number; bidStep: number },
): Promise<string> {
  return publish(seller, admin, {
    type: 'AUCTION',
    title: auction.title,
    description: 'Created by the Playwright suite.',
    auction: {
      startPrice: auction.startPrice,
      bidStep: auction.bidStep,
      endsAt: new Date(Date.now() + 60 * 60_000).toISOString(),
    },
  });
}

export async function setCartItem(
  customer: Session,
  productId: string,
  quantity: number,
): Promise<void> {
  await body(
    await customer.request.put(`${API}/cart/items/${productId}`, {
      headers: auth(customer),
      data: { quantity },
    }),
  );
}

export async function checkout(customer: Session): Promise<OrderBody> {
  return body<OrderBody>(
    await customer.request.post(`${API}/checkout`, {
      headers: { ...auth(customer), 'idempotency-key': randomUUID() },
      data: {},
    }),
  );
}

export async function buy(
  customer: Session,
  productId: string,
  quantity: number,
): Promise<OrderBody> {
  await setCartItem(customer, productId, quantity);
  return checkout(customer);
}

export async function getOrder(
  customer: Session,
  orderId: string,
): Promise<OrderBody> {
  return body<OrderBody>(
    await customer.request.get(`${API}/orders/${orderId}`, {
      headers: auth(customer),
    }),
  );
}

export async function waitForOrderStatus(
  customer: Session,
  orderId: string,
  status: string,
): Promise<OrderBody> {
  await expect
    .poll(async () => (await getOrder(customer, orderId)).status, {
      message: `order ${orderId} never reached ${status}`,
      timeout: 30_000,
    })
    .toBe(status);
  return getOrder(customer, orderId);
}

export async function productStock(
  request: APIRequestContext,
  productId: string,
): Promise<number> {
  const product = await body<{ stock: number }>(
    await request.get(`${API}/products/${productId}`),
  );
  return product.stock;
}

export async function waitForIndexed(
  request: APIRequestContext,
  query: string,
  total: number,
): Promise<void> {
  await expect
    .poll(
      async () => {
        const res = await body<{ meta: { total: number }; degraded: boolean }>(
          await request.get(`${API}/products`, { params: { q: query } }),
        );
        return res.degraded ? -1 : res.meta.total;
      },
      { message: `search index never had ${total} hits for "${query}"` },
    )
    .toBe(total);
}
