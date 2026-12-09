import Typography from '@mui/material/Typography';

export function ChangeBadge({ percent }: { percent: number | null }) {
  if (percent === null) {
    return (
      <Typography variant="caption" color="text.secondary">
        немає даних за попередній період
      </Typography>
    );
  }
  const rounded = Math.round(percent * 10) / 10;
  const color =
    rounded > 0
      ? 'success.main'
      : rounded < 0
        ? 'error.main'
        : 'text.secondary';
  return (
    <Typography variant="caption" color={color} sx={{ fontWeight: 600 }}>
      {rounded > 0 ? '+' : ''}
      {rounded}% до попередніх 30 днів
    </Typography>
  );
}
