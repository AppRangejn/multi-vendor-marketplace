import { fileURLToPath } from 'node:url';
import type { AliasOptions } from 'vite';

// Mirrors package.json "imports" (#common/*, #config/*, …) onto src/*.ts,
// because at runtime those aliases point at dist/.
export const srcAlias: AliasOptions = [
  {
    find: /^#(common|config|infrastructure|modules|generated)\/(.*)\.js$/,
    replacement: fileURLToPath(new URL('./src/$1/$2.ts', import.meta.url)),
  },
];
