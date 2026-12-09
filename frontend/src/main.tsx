import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router';
import { realtime } from '@/realtime';
import { RealtimeCacheSync } from '@/realtime/RealtimeCacheSync';
import { RealtimeProvider } from '@/realtime/RealtimeProvider';
import { router } from '@/routes';
import { store } from '@/store';
import { theme } from '@/theme';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <CssBaseline enableColorScheme />
        <RealtimeProvider client={realtime}>
          <RealtimeCacheSync />
          <RouterProvider router={router} />
        </RealtimeProvider>
      </ThemeProvider>
    </Provider>
  </StrictMode>,
);
