import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAppStore } from '@/store';
import { auction, authResponse } from '@/test/fixtures';
import { json, mockServer } from '@/test/server';
import { auctionApi } from './auction.api';
import { authApi } from './auth.api';

describe('authApi', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reloads auctions after login so isMine reflects the new viewer', async () => {
    mockServer((request) => {
      if (request.url.endsWith('/auth/login')) {
        return json(200, authResponse('access-1'));
      }
      const signedIn =
        request.headers.get('Authorization') === 'Bearer access-1';
      return json(200, auction({ isMine: signedIn }));
    });
    const store = createAppStore();
    const lot = auction().productId;
    const subscription = store.dispatch(
      auctionApi.endpoints.getAuction.initiate(lot),
    );
    await subscription;
    expect(
      auctionApi.endpoints.getAuction.select(lot)(store.getState()).data
        ?.isMine,
    ).toBe(false);

    await store.dispatch(
      authApi.endpoints.login.initiate({
        email: 'a@b.c',
        password: 'Password123!',
      }),
    );

    await vi.waitFor(() =>
      expect(
        auctionApi.endpoints.getAuction.select(lot)(store.getState()).data
          ?.isMine,
      ).toBe(true),
    );
    subscription.unsubscribe();
  });
});
