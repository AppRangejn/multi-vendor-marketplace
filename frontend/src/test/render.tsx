import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import type { RealtimeClient } from '@/realtime/client';
import { RealtimeContext } from '@/realtime/context';
import { type AppStore, createAppStore, type RootState } from '@/store';
import { theme } from '@/theme';

interface ProvidersOptions extends Omit<RenderOptions, 'wrapper'> {
  preloadedState?: Partial<RootState>;
  store?: AppStore;
  route?: string | { pathname: string; state?: unknown };
  realtime?: RealtimeClient | null;
}

export function renderWithProviders(
  ui: ReactElement,
  {
    preloadedState,
    store = createAppStore(preloadedState),
    route = '/',
    realtime = null,
    ...options
  }: ProvidersOptions = {},
) {
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <RealtimeContext value={realtime}>
          <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
        </RealtimeContext>
      </ThemeProvider>
    </Provider>
  );
  return { store, ...render(ui, { wrapper: Wrapper, ...options }) };
}
