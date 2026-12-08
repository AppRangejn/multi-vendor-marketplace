import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppStore } from '@/store';
import { authResponse } from '@/test/fixtures';
import { AUTH_STATUS, sessionStarted } from '../slices/auth.slice';
import { baseApi } from './base.api';

const probeApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    probe: build.query<{ ok: boolean }, string>({
      query: (id) => `/probe/${id}`,
    }),
  }),
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

function mockServer(handler: (request: Request) => Response) {
  const calls: Request[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((request: Request) => {
      calls.push(request);
      return Promise.resolve(handler(request));
    }),
  );
  return calls;
}

const loggedInStore = (token = 'expired') => {
  const store = createAppStore();
  store.dispatch(sessionStarted(authResponse(token)));
  return store;
};

const probe = (store: ReturnType<typeof createAppStore>, id: string) =>
  store.dispatch(probeApi.endpoints.probe.initiate(id));

describe('baseQueryWithReauth', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends the access token and the refresh cookie', async () => {
    const calls = mockServer(() => json(200, { ok: true }));
    const result = await probe(loggedInStore('access-1'), 'a');
    expect(result.data).toEqual({ ok: true });
    expect(calls[0].headers.get('Authorization')).toBe('Bearer access-1');
    expect(calls[0].credentials).toBe('include');
    expect(new URL(calls[0].url).pathname).toBe('/api/v1/probe/a');
  });

  it('refreshes once on 401 and retries with the new token', async () => {
    const calls = mockServer((request) => {
      if (request.url.endsWith('/auth/refresh')) {
        return json(200, authResponse('access-2'));
      }
      return request.headers.get('Authorization') === 'Bearer access-2'
        ? json(200, { ok: true })
        : json(401, { code: 'ACCESS_TOKEN_INVALID' });
    });
    const store = loggedInStore();

    const results = await Promise.all([probe(store, 'a'), probe(store, 'b')]);

    expect(results.map((result) => result.data)).toEqual([
      { ok: true },
      { ok: true },
    ]);
    expect(calls.filter((c) => c.url.endsWith('/auth/refresh'))).toHaveLength(
      1,
    );
    expect(store.getState().auth.accessToken).toBe('access-2');
  });

  it('ends the session when the refresh token is rejected', async () => {
    mockServer(() => json(401, { code: 'REFRESH_TOKEN_INVALID' }));
    const store = loggedInStore();

    const result = await probe(store, 'a');

    expect(result.error).toMatchObject({ status: 401 });
    expect(store.getState().auth).toMatchObject({
      accessToken: null,
      user: null,
      status: AUTH_STATUS.ANONYMOUS,
    });
  });
});
