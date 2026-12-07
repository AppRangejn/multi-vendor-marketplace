import { fileURLToPath } from 'node:url';
import type { AliasOptions } from 'vite';

export const srcAlias: AliasOptions = [
  {
    find: /^#(common|config|infrastructure|modules|generated)\/(.*)\.js$/,
    replacement: fileURLToPath(new URL('./src/$1/$2.ts', import.meta.url)),
  },
];
