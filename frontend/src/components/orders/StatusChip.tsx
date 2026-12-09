import Chip, { type ChipProps } from '@mui/material/Chip';

interface StatusChipProps<T extends string> {
  status: T;
  labels: Readonly<Record<T, string>>;
  colors: Readonly<Record<T, ChipProps['color']>>;
}

export function StatusChip<T extends string>({
  status,
  labels,
  colors,
}: StatusChipProps<T>) {
  return (
    <Chip
      size="small"
      label={labels[status] ?? status}
      color={colors[status] ?? 'default'}
    />
  );
}
