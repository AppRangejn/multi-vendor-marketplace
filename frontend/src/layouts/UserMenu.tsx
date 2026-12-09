import AccountCircle from '@mui/icons-material/AccountCircle';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import ListItemText from '@mui/material/ListItemText';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router';
import { ROLE } from '@/constants/roles';
import { ROUTES } from '@/constants/routes';
import { useAuth } from '@/hooks/useAuth';
import { useLogoutMutation } from '@/store/api/auth.api';

export function UserMenu() {
  const { user, hasRole } = useAuth();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [logout] = useLogoutMutation();
  const navigate = useNavigate();
  const close = () => setAnchor(null);

  if (!user) return null;

  const links = [
    { to: ROUTES.ACCOUNT, label: 'Мій кабінет', visible: true },
    {
      to: ROUTES.SELLER,
      label: 'Кабінет продавця',
      visible: hasRole(ROLE.SELLER),
    },
    {
      to: ROUTES.SELLER_APPLY,
      label: 'Стати продавцем',
      visible: hasRole(ROLE.CUSTOMER) && !hasRole(ROLE.SELLER),
    },
    { to: ROUTES.ADMIN, label: 'Адмін-панель', visible: hasRole(ROLE.ADMIN) },
  ].filter((link) => link.visible);

  const signOut = async () => {
    close();
    await logout();
    navigate(ROUTES.HOME, { replace: true });
  };

  return (
    <>
      <IconButton
        color="inherit"
        aria-label="Меню користувача"
        aria-haspopup="menu"
        onClick={(event) => setAnchor(event.currentTarget)}
      >
        <AccountCircle />
      </IconButton>
      <Menu anchorEl={anchor} open={!!anchor} onClose={close}>
        <MenuItem disabled>
          <ListItemText primary={user.name} secondary={user.email} />
        </MenuItem>
        <Divider />
        {links.map((link) => (
          <MenuItem
            key={link.to}
            component={RouterLink}
            to={link.to}
            onClick={close}
          >
            {link.label}
          </MenuItem>
        ))}
        <Divider />
        <MenuItem onClick={signOut}>Вийти</MenuItem>
      </Menu>
    </>
  );
}
