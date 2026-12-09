import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Link from '@mui/material/Link';
import Toolbar from '@mui/material/Toolbar';
import { Link as RouterLink, Outlet } from 'react-router';
import { ConnectionStatusBanner } from '@/components/feedback/ConnectionStatusBanner';
import { NotificationCenter } from '@/components/feedback/NotificationCenter';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/hooks/useAuth';
import { AUTH_STATUS } from '@/store/slices/auth.slice';
import { CartButton } from './CartButton';
import { UserMenu } from './UserMenu';

export function MainLayout() {
  const { status } = useAuth();
  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <AppBar
        position="sticky"
        color="default"
        elevation={0}
        sx={{ borderBottom: 1, borderColor: 'divider' }}
      >
        <Toolbar sx={{ gap: 2 }}>
          <Link
            component={RouterLink}
            to={ROUTES.HOME}
            underline="none"
            color="inherit"
            variant="h6"
            sx={{ fontWeight: 700, flexGrow: 1 }}
          >
            Marketplace
          </Link>
          {status === AUTH_STATUS.AUTHENTICATED && (
            <>
              <CartButton />
              <UserMenu />
            </>
          )}
          {status === AUTH_STATUS.ANONYMOUS && (
            <>
              <Button component={RouterLink} to={ROUTES.LOGIN} color="inherit">
                Увійти
              </Button>
              <Button
                component={RouterLink}
                to={ROUTES.REGISTER}
                variant="contained"
              >
                Реєстрація
              </Button>
            </>
          )}
        </Toolbar>
        <ConnectionStatusBanner />
      </AppBar>
      <Container component="main" sx={{ py: 4, flexGrow: 1 }}>
        <Outlet />
      </Container>
      <NotificationCenter />
    </Box>
  );
}
