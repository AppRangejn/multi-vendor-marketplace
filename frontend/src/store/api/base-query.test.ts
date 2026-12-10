import { afterEach, describe, expect, it, vi } from 'vitest';
import { AUTH_REFRESH_LOCK } from '@/constants/api';
import { createAppStore } from '@/store';
import { authResponse } from '@/test/fixtures';
import { json, mockServer } from '@/test/server';
import { AUTH_STATUS, sessionStarted } from '../slices/auth.slice';
import { authApi } from './auth.api';
import { baseApi } from './base.api';

const probeApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    probe: build.query<{ ok: boolean }, string>({
      query: (id) => `/probe/${id}`,
    }),
  }),
});

const loggedInStore = (token = 'expired') => {
  const store = createAppStore();
  store.dispatch(sessionStarted(authResponse(token)));
  return store;
};

const offline = () => Promise.reject(new TypeError('Failed to fetch'));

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

  it('retries anonymously once the session is gone so public pages still load', async () => {
    const calls = mockServer((request) => {
      if (request.url.endsWith('/auth/refresh')) {
        return json(401, { code: 'REFRESH_TOKEN_INVALID' });
      }
      return request.headers.get('Authorization')
        ? json(401, { code: 'ACCESS_TOKEN_INVALID' })
        : json(200, { ok: true });
    });
    const store = loggedInStore();

    const result = await probe(store, 'public');

    expect(result.data).toEqual({ ok: true });
    const probes = calls.filter((c) => c.url.endsWith('/probe/public'));
    expect(probes.map((c) => c.headers.get('Authorization'))).toEqual([
      'Bearer expired',
      null,
    ]);
    expect(store.getState().auth.status).toBe(AUTH_STATUS.ANONYMOUS);
  });

  it.each([
    ['the network is down', offline],
    ['the server fails', () => json(503, { code: 'SERVICE_UNAVAILABLE' })],
  ])(
    'keeps the session when the refresh fails because %s',
    async (_, reply) => {
      mockServer((request) =>
        request.url.endsWith('/auth/refresh')
          ? reply()
          : json(401, { code: 'ACCESS_TOKEN_INVALID' }),
      );
      const store = loggedInStore('access-1');

      const result = await probe(store, 'a');

      expect(result.error).toMatchObject({ status: 401 });
      expect(store.getState().auth).toMatchObject({
        accessToken: 'access-1',
        status: AUTH_STATUS.AUTHENTICATED,
      });
    },
  );

  it('falls back to a guest when the session cannot be restored on start', async () => {
    mockServer(offline);
    const store = createAppStore();

    await store.dispatch(authApi.endpoints.restoreSession.initiate());

    expect(store.getState().auth.status).toBe(AUTH_STATUS.ANONYMOUS);
  });

  it('does not refresh when the credentials are wrong', async () => {
    const calls = mockServer(() => json(401, { code: 'INVALID_CREDENTIALS' }));
    const store = createAppStore();

    const result = await store.dispatch(
      authApi.endpoints.login.initiate({
        email: 'buyer@test.local',
        password: 'wrong-password',
      }),
    );

    expect(result.error).toMatchObject({ status: 401 });
    expect(calls).toHaveLength(1);
  });

  it('waits for another tab to finish refreshing before refreshing itself', async () => {
    let releaseOtherTab: () => void = () => undefined;
    const otherTab = new Promise<void>((resolve) => {
      releaseOtherTab = resolve;
    });
    const lockNames: string[] = [];
    vi.stubGlobal('navigator', {
      ...navigator,
      locks: {
        request: async (name: string, task: () => Promise<unknown>) => {
          lockNames.push(name);
          await otherTab;
          return task();
        },
      },
    });
    const calls = mockServer((request) =>
      request.url.endsWith('/auth/refresh')
        ? json(200, authResponse('rotated-by-this-tab'))
        : request.headers.get('Authorization') === 'Bearer rotated-by-this-tab'
          ? json(200, { ok: true })
          : json(401, { code: 'ACCESS_TOKEN_INVALID' }),
    );
    const store = loggedInStore();

    const pending = probe(store, 'a');
    await vi.waitFor(() => expect(lockNames).toEqual([AUTH_REFRESH_LOCK]));
    expect(calls.filter((c) => c.url.endsWith('/auth/refresh'))).toHaveLength(
      0,
    );

    releaseOtherTab();

    expect((await pending).data).toEqual({ ok: true });
    expect(calls.filter((c) => c.url.endsWith('/auth/refresh'))).toHaveLength(
      1,
    );
  });
});
