import type { Decorator, Preview } from '@storybook/react-vite';
import {
  type StoryEnvironment,
  StoryProviders,
} from '../src/stories/StoryProviders';

const withProviders: Decorator = (Story, context) => (
  <StoryProviders
    environment={(context.parameters.environment ?? {}) as StoryEnvironment}
  >
    <Story />
  </StoryProviders>
);

const preview: Preview = {
  decorators: [withProviders],
  parameters: {
    layout: 'centered',
    controls: { expanded: true },
  },
};

export default preview;
