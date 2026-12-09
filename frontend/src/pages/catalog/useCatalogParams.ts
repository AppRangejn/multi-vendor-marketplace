import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { CatalogFilters } from '@/types/catalog';
import { readCatalogParams, writeCatalogParams } from '@/utils/catalog-params';

export function useCatalogParams() {
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => readCatalogParams(params), [params]);

  const update = useCallback(
    (patch: Partial<CatalogFilters>, options: { replace?: boolean } = {}) =>
      setParams(
        (current) => {
          const { filters } = readCatalogParams(current);
          return writeCatalogParams({
            filters: { ...filters, ...patch },
            page: 1,
          });
        },
        { replace: options.replace },
      ),
    [setParams],
  );

  const setPage = useCallback(
    (page: number) =>
      setParams((current) =>
        writeCatalogParams({ ...readCatalogParams(current), page }),
      ),
    [setParams],
  );

  const reset = useCallback(
    () =>
      setParams((current) =>
        writeCatalogParams({
          filters: { q: readCatalogParams(current).filters.q },
          page: 1,
        }),
      ),
    [setParams],
  );

  return { ...state, update, setPage, reset };
}
