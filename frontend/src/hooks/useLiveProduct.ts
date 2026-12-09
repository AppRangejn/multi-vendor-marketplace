import { useState } from 'react';
import { PRODUCT_TYPE } from '@/constants/catalog';
import { WS_CHANNEL } from '@/constants/realtime';
import { useLiveChannel } from '@/realtime/hooks';
import type { Product, ProductLiveState } from '@/types/catalog';
import type { ProductLiveData } from '@/types/realtime';

interface LiveOverride extends Partial<ProductLiveState> {
  productId: string;
  version: number;
  gone?: boolean;
}

export function useLiveProduct(
  product: Product | undefined,
): ProductLiveState | undefined {
  const [override, setOverride] = useState<LiveOverride | null>(null);
  const productId = product?.id;
  const live = product?.type === PRODUCT_TYPE.FIXED_PRICE;

  const apply = (id: string, version: number, data: Partial<ProductLiveData>) =>
    setOverride((current) => {
      const previous = current?.productId === id ? current : null;
      if (previous && previous.version > version) return previous;
      return {
        productId: id,
        version,
        stock: data.stock ?? previous?.stock,
        price: data.price === undefined ? previous?.price : data.price,
        available: data.available ?? previous?.available,
      };
    });

  useLiveChannel<ProductLiveData & { version: number }, ProductLiveData>(
    WS_CHANNEL.PRODUCT,
    live ? productId : null,
    {
      onSnapshot: (snapshot) =>
        apply(snapshot.productId, snapshot.version, snapshot),
      onUpdate: (message) =>
        apply(message.data.productId, message.version, message.data),
      onError: () => {
        if (productId) setOverride({ productId, version: 0, gone: true });
      },
    },
  );

  if (!product) return undefined;
  const mine = override?.productId === product.id ? override : null;
  if (mine?.gone) return { stock: 0, price: product.price, available: false };
  const fresh = mine && mine.version >= product.version ? mine : null;
  return {
    stock: fresh?.stock ?? product.stock,
    price: fresh?.price === undefined ? product.price : fresh.price,
    available: fresh?.available ?? true,
  };
}
