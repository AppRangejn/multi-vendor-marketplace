import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import { Outlet } from 'react-router';

export function AuthLayout() {
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', py: { xs: 2, sm: 6 } }}>
      <Paper
        variant="outlined"
        sx={{ p: { xs: 3, sm: 4 }, width: '100%', maxWidth: 420 }}
      >
        <Outlet />
      </Paper>
    </Box>
  );
}
