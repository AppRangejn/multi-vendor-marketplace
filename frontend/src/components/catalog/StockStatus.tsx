import Chip from '@mui/material/Chip';
import type { ProductLiveState } from '@/types/catalog';

const LOW_STOCK = 5;

export function StockStatus({ state }: { state: ProductLiveState }) {
  if (!state.available) return <Chip size="small" label="Недоступний" />;
  if (state.stock <= 0)
    return (
      <Chip
        size="small"
        color="default"
        variant="outlined"
        label="Немає в наявності"
      />
    );
  if (state.stock <= LOW_STOCK) {
    return (
      <Chip
        size="small"
        color="warning"
        label={`Залишилось ${state.stock} шт.`}
      />
    );
  }
  return (
    <Chip size="small" color="success" variant="outlined" label="В наявності" />
  );
}
