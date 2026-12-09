import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { type ReactNode, useState } from 'react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import type { RealtimeClient } from '@/realtime/client';
import { RealtimeContext } from '@/realtime/context';
import { createAppStore, type RootState } from '@/store';
import { theme } from '@/theme';

export interface StoryEnvironment {
  preloadedState?: Partial<RootState>;
  realtime?: RealtimeClient;
  route?: string;
}

export function StoryProviders({
  environment,
  children,
}: {
  environment: StoryEnvironment;
  children: ReactNode;
}) {
  const [store] = useState(() => createAppStore(environment.preloadedState));
  return (
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <RealtimeContext value={environment.realtime ?? null}>
          <MemoryRouter initialEntries={[environment.route ?? '/']}>
            {children}
          </MemoryRouter>
        </RealtimeContext>
      </ThemeProvider>
    </Provider>
  );
}
