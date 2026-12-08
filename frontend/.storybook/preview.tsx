import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import type { Decorator, Preview } from '@storybook/react-vite';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router';
import { createAppStore } from '../src/store';
import { theme } from '../src/theme';

const withProviders: Decorator = (Story) => (
  <Provider store={createAppStore()}>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <MemoryRouter>
        <Story />
      </MemoryRouter>
    </ThemeProvider>
  </Provider>
);

const preview: Preview = {
  decorators: [withProviders],
  parameters: {
    layout: 'centered',
    controls: { expanded: true },
  },
};

export default preview;
