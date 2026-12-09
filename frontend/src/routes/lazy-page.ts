import type { ComponentType } from 'react';

export const lazyPage =
  <TModule>(
    load: () => Promise<TModule>,
    pick: (module: TModule) => ComponentType,
  ) =>
  async (): Promise<{ Component: ComponentType }> => ({
    Component: pick(await load()),
  });
