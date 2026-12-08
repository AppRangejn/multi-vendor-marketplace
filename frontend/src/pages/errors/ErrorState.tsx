import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from 'react-router';
import { ROUTES } from '@/constants/routes';

interface ErrorStateProps {
  code: string;
  title: string;
  description: string;
}

export function ErrorState({ code, title, description }: ErrorStateProps) {
  return (
    <Stack
      spacing={2}
      sx={{ alignItems: 'center', textAlign: 'center', py: 8 }}
    >
      <Typography
        variant="h2"
        component="p"
        color="primary"
        sx={{ fontWeight: 700 }}
      >
        {code}
      </Typography>
      <Typography variant="h5" component="h1">
        {title}
      </Typography>
      <Typography color="text.secondary">{description}</Typography>
      <Button component={RouterLink} to={ROUTES.HOME} variant="contained">
        На головну
      </Button>
    </Stack>
  );
}
