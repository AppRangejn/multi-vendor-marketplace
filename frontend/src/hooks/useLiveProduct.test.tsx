import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { RealtimeContext } from '@/realtime/context';
import { fakeRealtime } from '@/test/fake-realtime';
import { product } from '@/test/fixtures';
import type { Product } from '@/types/catalog';
import { useLiveProduct } from './useLiveProduct';

const CHANNEL = 'product:11111111-1111-4111-8111-111111111111';

function setup(initial: Product) {
  const realtime = fakeRealtime();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RealtimeContext value={realtime.client}>{children}</RealtimeContext>
  );
  const hook = renderHook(({ value }) => useLiveProduct(value), {
    wrapper,
    initialProps: { value: initial },
  });
  return { realtime, hook };
}

describe('useLiveProduct', () => {
  it('starts from the REST data and follows newer live versions', () => {
    const { realtime, hook } = setup(product());
    expect(hook.result.current).toEqual({
      stock: 12,
      price: 250000,
      available: true,
    });

    act(() =>
      realtime.update(CHANNEL, 4, {
        productId: product().id,
        stock: 11,
        available: true,
      }),
    );
    expect(hook.result.current?.stock).toBe(11);

    act(() =>
      realtime.update(CHANNEL, 2, {
        productId: product().id,
        stock: 99,
        available: true,
      }),
    );
    expect(hook.result.current?.stock).toBe(11);
  });

  it('prefers a newer REST refetch over an older live value', () => {
    const { realtime, hook } = setup(product());
    act(() =>
      realtime.update(CHANNEL, 4, {
        productId: product().id,
        stock: 11,
        available: true,
      }),
    );
    hook.rerender({ value: product({ version: 6, stock: 5 }) });
    expect(hook.result.current?.stock).toBe(5);
  });

  it('marks the product unavailable when it is unpublished', () => {
    const { realtime, hook } = setup(product());
    act(() =>
      realtime.update(CHANNEL, 4, {
        productId: product().id,
        available: false,
      }),
    );
    expect(hook.result.current?.available).toBe(false);
    act(() => realtime.fail(CHANNEL));
    expect(hook.result.current).toEqual({
      stock: 0,
      price: 250000,
      available: false,
    });
  });

  it('does not subscribe to auction lots', () => {
    const { realtime } = setup(product({ type: 'AUCTION' }));
    expect(realtime.subscribers(CHANNEL)).toBe(0);
  });
});
