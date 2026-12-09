import { useGetPublicSellerQuery } from '@/store/api/catalog.api';

export function useSellerName(
  sellerId: string | undefined,
  knownName?: string,
): string | undefined {
  const { data } = useGetPublicSellerQuery(sellerId ?? '', {
    skip: !sellerId || knownName !== undefined,
  });
  return knownName ?? data?.storeName;
}
