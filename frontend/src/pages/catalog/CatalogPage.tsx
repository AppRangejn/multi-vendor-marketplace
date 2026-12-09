import FilterListIcon from '@mui/icons-material/FilterList';
import Alert from '@mui/material/Alert';
import Badge from '@mui/material/Badge';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Drawer from '@mui/material/Drawer';
import MenuItem from '@mui/material/MenuItem';
import Pagination from '@mui/material/Pagination';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { useCallback, useMemo, useState } from 'react';
import { CatalogFilters } from '@/components/catalog/CatalogFilters';
import { CatalogSearchField } from '@/components/catalog/CatalogSearchField';
import { ProductGrid } from '@/components/catalog/ProductGrid';
import { QueryError } from '@/components/feedback/QueryError';
import {
  CATALOG_PAGE_SIZE,
  SEARCH_SORT,
  SEARCH_SORT_LABEL,
  type SearchSort,
} from '@/constants/catalog';
import {
  useGetCatalogQuery,
  useGetCategoriesQuery,
} from '@/store/api/catalog.api';
import { countActiveFilters, toCatalogQuery } from '@/utils/catalog-params';
import { useSellerName } from '@/hooks/useSellerName';
import { useCatalogParams } from './useCatalogParams';

const FILTERS_WIDTH = 260;

export function CatalogPage() {
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('md'));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { filters, page, update, setPage, reset } = useCatalogParams();
  const query = useMemo(
    () => toCatalogQuery({ filters, page }),
    [filters, page],
  );
  const catalog = useGetCatalogQuery(query);
  const categories = useGetCategoriesQuery();
  const data = catalog.data;
  const pages = data
    ? Math.max(1, Math.ceil(data.meta.total / CATALOG_PAGE_SIZE))
    : 1;
  const sortOptions = Object.values(SEARCH_SORT).filter(
    (sort) => filters.q || sort !== SEARCH_SORT.RELEVANCE,
  );
  const sort =
    filters.sort ?? (filters.q ? SEARCH_SORT.RELEVANCE : SEARCH_SORT.NEWEST);
  const activeFilters = countActiveFilters(filters);
  const sellerNames = useMemo(
    () =>
      Object.fromEntries(
        (data?.items ?? []).map(({ seller }) => [seller.id, seller.storeName]),
      ),
    [data],
  );
  const sellerName = useSellerName(
    filters.sellerId,
    filters.sellerId ? sellerNames[filters.sellerId] : undefined,
  );

  const search = useCallback(
    (q: string | undefined) =>
      update({ q, sort: undefined }, { replace: true }),
    [update],
  );

  const filtersPanel = (
    <CatalogFilters
      filters={filters}
      categories={categories.data ?? []}
      facets={data?.facets}
      sellerNames={sellerNames}
      onChange={update}
      onReset={reset}
    />
  );

  return (
    <Box
      sx={{
        display: 'grid',
        gap: 3,
        gridTemplateColumns: { md: `${FILTERS_WIDTH}px 1fr` },
      }}
    >
      {desktop ? (
        <Box>{filtersPanel}</Box>
      ) : (
        <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)}>
          <Box sx={{ width: FILTERS_WIDTH + 40, p: 2 }}>{filtersPanel}</Box>
        </Drawer>
      )}

      <Stack spacing={2} sx={{ minWidth: 0 }}>
        <Typography variant="h4" component="h1">
          Каталог
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
          <CatalogSearchField value={filters.q} onSearch={search} />
          <TextField
            select
            label="Сортування"
            value={sort}
            onChange={(event) =>
              update({ sort: event.target.value as SearchSort })
            }
            sx={{ minWidth: { sm: 220 } }}
          >
            {sortOptions.map((option) => (
              <MenuItem key={option} value={option}>
                {SEARCH_SORT_LABEL[option]}
              </MenuItem>
            ))}
          </TextField>
          {!desktop && (
            <Button
              variant="outlined"
              onClick={() => setDrawerOpen(true)}
              startIcon={
                <Badge badgeContent={activeFilters} color="primary">
                  <FilterListIcon />
                </Badge>
              }
            >
              Фільтри
            </Button>
          )}
        </Stack>

        {filters.sellerId && (
          <Box>
            <Chip
              label={`Продавець: ${sellerName ?? '…'}`}
              onDelete={() => update({ sellerId: undefined })}
            />
          </Box>
        )}

        {data?.degraded && (
          <Alert severity="info">
            Пошук працює в спрощеному режимі, результати можуть бути менш
            точними.
          </Alert>
        )}

        {catalog.isError ? (
          <QueryError
            error={catalog.error}
            onRetry={() => void catalog.refetch()}
          />
        ) : (
          <>
            <Typography
              variant="body2"
              color="text.secondary"
              aria-live="polite"
            >
              {data ? `Знайдено товарів: ${data.meta.total}` : 'Завантаження…'}
            </Typography>
            <Box
              sx={{
                opacity: catalog.isFetching && data ? 0.6 : 1,
                transition: 'opacity .2s',
              }}
            >
              <ProductGrid products={data?.items ?? []} loading={!data} />
            </Box>
            {data && data.items.length === 0 && (
              <Stack spacing={1} sx={{ alignItems: 'center', py: 6 }}>
                <Typography variant="h6">Нічого не знайдено</Typography>
                <Typography color="text.secondary">
                  Спробуйте змінити запит або скинути фільтри.
                </Typography>
                <Button onClick={reset}>Скинути фільтри</Button>
              </Stack>
            )}
            {pages > 1 && (
              <Pagination
                count={pages}
                page={Math.min(page, pages)}
                onChange={(_event, next) => {
                  setPage(next);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                sx={{ alignSelf: 'center' }}
              />
            )}
          </>
        )}
      </Stack>
    </Box>
  );
}
