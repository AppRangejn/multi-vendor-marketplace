import Add from '@mui/icons-material/Add';
import Remove from '@mui/icons-material/Remove';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

interface QuantityStepperProps {
  value: number;
  min?: number;
  max: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  label: string;
}

export function QuantityStepper({
  value,
  min = 1,
  max,
  onChange,
  disabled,
  label,
}: QuantityStepperProps) {
  return (
    <Stack
      direction="row"
      spacing={0.5}
      role="group"
      aria-label={label}
      sx={{ alignItems: 'center' }}
    >
      <IconButton
        size="small"
        aria-label="Зменшити кількість"
        disabled={disabled || value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Remove fontSize="small" />
      </IconButton>
      <Typography
        sx={{
          minWidth: 28,
          textAlign: 'center',
          fontVariantNumeric: 'tabular-nums',
        }}
        aria-live="polite"
      >
        {value}
      </Typography>
      <IconButton
        size="small"
        aria-label="Збільшити кількість"
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Add fontSize="small" />
      </IconButton>
    </Stack>
  );
}
