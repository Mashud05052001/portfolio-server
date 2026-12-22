import pluginJs from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

export default [
  { ignores: ['node_modules/', 'dist/'] },
  pluginJs.configs.recommended,
  ...tseslint.configs.recommended,
  prettier,
];
