import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router';
import type { CatalogFilters } from '@/types/catalog';
import {
  type CatalogState,
  readCatalogParams,
  writeCatalogParams,
} from '@/utils/catalog-params';

export function useCatalogParams() {
  const [params, setParams] = useSearchParams();
  const state = useMemo(() => readCatalogParams(params), [params]);
  const latest = useRef(params);

  useLayoutEffect(() => {
    latest.current = params;
  }, [params]);

  const write = useCallback(
    (
      next: (current: CatalogState) => CatalogState,
      options: { replace?: boolean } = {},
    ) => {
      const nextParams = writeCatalogParams(
        next(readCatalogParams(latest.current)),
      );
      latest.current = nextParams;
      setParams(nextParams, { replace: options.replace });
    },
    [setParams],
  );

  const update = useCallback(
    (patch: Partial<CatalogFilters>, options: { replace?: boolean } = {}) =>
      write(
        ({ filters }) => ({ filters: { ...filters, ...patch }, page: 1 }),
        options,
      ),
    [write],
  );

  const setPage = useCallback(
    (page: number) => write((current) => ({ ...current, page })),
    [write],
  );

  const reset = useCallback(
    () => write(({ filters }) => ({ filters: { q: filters.q }, page: 1 })),
    [write],
  );

  return { ...state, update, setPage, reset };
}
