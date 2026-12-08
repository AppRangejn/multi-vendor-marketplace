import Box from '@mui/material/Box';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemText from '@mui/material/ListItemText';
import Paper from '@mui/material/Paper';
import Typography from '@mui/material/Typography';
import { NavLink, Outlet } from 'react-router';

export interface DashboardNavItem {
  to: string;
  label: string;
  end?: boolean;
}

interface DashboardLayoutProps {
  title: string;
  navItems: readonly DashboardNavItem[];
}

export function DashboardLayout({ title, navItems }: DashboardLayoutProps) {
  return (
    <Box
      sx={{ display: 'grid', gap: 3, gridTemplateColumns: { md: '240px 1fr' } }}
    >
      <Paper
        variant="outlined"
        component="nav"
        aria-label={title}
        sx={{ alignSelf: 'start' }}
      >
        <Typography
          variant="overline"
          sx={{ display: 'block', px: 2, pt: 1.5 }}
        >
          {title}
        </Typography>
        <List dense>
          {navItems.map((item) => (
            <ListItemButton
              key={item.to}
              component={NavLink}
              to={item.to}
              end={item.end}
            >
              <ListItemText primary={item.label} />
            </ListItemButton>
          ))}
        </List>
      </Paper>
      <Box sx={{ minWidth: 0 }}>
        <Outlet />
      </Box>
    </Box>
  );
}
