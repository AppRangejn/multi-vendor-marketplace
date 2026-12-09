import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import {
  isRouteErrorResponse,
  Link as RouterLink,
  useRouteError,
} from 'react-router';
import { ROUTES } from '@/constants/routes';
import { NotFoundPage } from './NotFoundPage';

const HTTP_NOT_FOUND = 404;

const STALE_BUNDLE_MESSAGES = [
  'dynamically imported module',
  'Importing a module script failed',
  'Unable to preload',
];

const isStaleBundle = (error: unknown): boolean =>
  error instanceof Error &&
  STALE_BUNDLE_MESSAGES.some((message) => error.message.includes(message));

export function RouteErrorPage() {
  const error = useRouteError();

  if (isRouteErrorResponse(error) && error.status === HTTP_NOT_FOUND) {
    return <NotFoundPage />;
  }

  const stale = isStaleBundle(error);

  return (
    <Stack
      spacing={2}
      role="alert"
      sx={{ alignItems: 'center', textAlign: 'center', py: 8, px: 2 }}
    >
      <Typography variant="h5" component="h1">
        {stale ? 'Вийшла нова версія сайту' : 'Щось пішло не так'}
      </Typography>
      <Typography color="text.secondary">
        {stale
          ? 'Оновіть сторінку, щоб завантажити актуальну версію.'
          : 'Сталася неочікувана помилка. Спробуйте оновити сторінку.'}
      </Typography>
      <Stack direction="row" spacing={1}>
        <Button variant="contained" onClick={() => window.location.reload()}>
          Оновити сторінку
        </Button>
        <Button component={RouterLink} to={ROUTES.HOME} reloadDocument>
          На головну
        </Button>
      </Stack>
    </Stack>
  );
}
