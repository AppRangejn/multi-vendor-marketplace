import Button from '@mui/material/Button';
import Divider from '@mui/material/Divider';
import FormControlLabel from '@mui/material/FormControlLabel';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Rating from '@mui/material/Rating';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Typography from '@mui/material/Typography';
import type { ReactNode } from 'react';
import {
  MIN_RATING_OPTIONS,
  PRODUCT_TYPE,
  PRODUCT_TYPE_LABEL,
  type ProductType,
} from '@/constants/catalog';
import type {
  CatalogFacets,
  CatalogFilters as Filters,
  CategoryNode,
} from '@/types/catalog';
import { CategoryTree } from './CategoryTree';
import { PriceRangeForm } from './PriceRangeForm';
import { SellerFacet } from './SellerFacet';

const ANY = '';

interface CatalogFiltersProps {
  filters: Filters;
  categories: CategoryNode[];
  facets?: CatalogFacets;
  sellerNames: Record<string, string>;
  onChange: (patch: Partial<Filters>) => void;
  onReset: () => void;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack spacing={1}>
      <Typography variant="subtitle2" component="h3">
        {title}
      </Typography>
      {children}
    </Stack>
  );
}

const withCount = (label: string, count: number | undefined) =>
  count === undefined ? label : `${label} (${count})`;

export function CatalogFilters({
  filters,
  categories,
  facets,
  sellerNames,
  onChange,
  onReset,
}: CatalogFiltersProps) {
  const sellerCounts = facets?.sellerId ?? {};
  const showSellers =
    !!filters.sellerId || Object.keys(sellerCounts).length > 0;

  return (
    <Stack
      spacing={2}
      divider={<Divider flexItem />}
      component="aside"
      aria-label="Фільтри"
    >
      <Section title="Категорія">
        <CategoryTree
          categories={categories}
          counts={facets?.categoryId ?? {}}
          selectedId={filters.categoryId}
          onSelect={(categoryId) => onChange({ categoryId })}
        />
      </Section>

      <Section title="Тип товару">
        <RadioGroup
          value={filters.type ?? ANY}
          onChange={(event) =>
            onChange({
              type: (event.target.value || undefined) as
                ProductType | undefined,
            })
          }
        >
          <FormControlLabel
            value={ANY}
            control={<Radio size="small" />}
            label="Усі"
          />
          {Object.values(PRODUCT_TYPE).map((type) => (
            <FormControlLabel
              key={type}
              value={type}
              control={<Radio size="small" />}
              label={withCount(PRODUCT_TYPE_LABEL[type], facets?.type[type])}
            />
          ))}
        </RadioGroup>
      </Section>

      {showSellers && (
        <Section title="Продавець">
          <SellerFacet
            counts={sellerCounts}
            names={sellerNames}
            selectedId={filters.sellerId}
            onSelect={(sellerId) => onChange({ sellerId })}
          />
        </Section>
      )}

      <Section title="Ціна">
        <PriceRangeForm
          minPrice={filters.minPrice}
          maxPrice={filters.maxPrice}
          onApply={(range) => onChange(range)}
        />
      </Section>

      <Section title="Рейтинг">
        <RadioGroup
          value={
            filters.minRating === undefined ? ANY : String(filters.minRating)
          }
          onChange={(event) =>
            onChange({
              minRating: event.target.value
                ? Number(event.target.value)
                : undefined,
            })
          }
        >
          <FormControlLabel
            value={ANY}
            control={<Radio size="small" />}
            label="Будь-який"
          />
          {MIN_RATING_OPTIONS.map((value) => (
            <FormControlLabel
              key={value}
              value={String(value)}
              control={<Radio size="small" />}
              label={
                <Stack
                  direction="row"
                  spacing={0.5}
                  sx={{ alignItems: 'center' }}
                >
                  <Rating value={value} size="small" readOnly />
                  <Typography variant="body2">і вище</Typography>
                </Stack>
              }
            />
          ))}
        </RadioGroup>
      </Section>

      <FormControlLabel
        control={
          <Switch
            checked={!!filters.inStock}
            onChange={(event) =>
              onChange({ inStock: event.target.checked || undefined })
            }
          />
        }
        label={withCount('Тільки в наявності', facets?.inStock.true)}
      />

      <Button onClick={onReset}>Скинути фільтри</Button>
    </Stack>
  );
}
