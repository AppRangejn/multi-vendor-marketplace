import { composeStories, setProjectAnnotations } from '@storybook/react-vite';
import { cleanup } from '@testing-library/react';
import { afterEach, describe, it } from 'vitest';
import preview from '../../.storybook/preview';

setProjectAnnotations(preview);

type StoryModule = Parameters<typeof composeStories>[0];
type RunnableStory = { run: () => Promise<void> };

const modules = import.meta.glob<StoryModule>('../**/*.stories.tsx', {
  eager: true,
});

afterEach(() => cleanup());

for (const [path, module] of Object.entries(modules)) {
  describe(path.replace('../', ''), () => {
    for (const [name, story] of Object.entries(composeStories(module)) as [
      string,
      RunnableStory,
    ][]) {
      it(name, async () => {
        await story.run();
      });
    }
  });
}
