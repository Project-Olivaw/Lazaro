// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const prettier = require('eslint-config-prettier');

module.exports = defineConfig([
  expoConfig,
  prettier,
  {
    ignores: [
      'dist/*',
      '.expo/*',
      'node_modules/*',
      'assets/*',
      'ios/*',
      'android/*',
      'modules/*/android/*',
      'modules/*/ios/*',
    ],
  },
  // eslint-plugin-react's version auto-detection crashes react/display-name on newer eslint: pin it.
  { settings: { react: { version: '19.3' } } },
  {
    // Pure logic: no React, no Expo, no react-native, no native module. Vitest runs these on node.
    files: ['src/**/logic/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                'react',
                'react/*',
                'react-native',
                'react-native/*',
                'react-native-*',
                'expo',
                'expo-*',
                '@expo/*',
                '@react-native-*/*',
                'phosphor-react-native',
                'zustand',
                'zustand/*',
                'lazaro-net',
              ],
              message: 'logic/ is pure: no React, React Native, Expo, store or native-module imports.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['tools/**/*.mjs', 'plugins/**/*.js'],
    languageOptions: {
      globals: {
        Buffer: 'readonly',
        process: 'readonly',
        console: 'readonly',
        require: 'readonly',
        module: 'writable',
        __dirname: 'readonly',
      },
    },
  },
  {
    // One token file: a hex colour anywhere but theme.ts is a lint error, not a review comment.
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    ignores: ['src/ui/theme.ts', 'src/ui/contrast.ts', 'src/**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        { selector: 'Literal[value=/^#[0-9a-fA-F]{3,8}$/]', message: 'Colours live in src/ui/theme.ts only.' },
        {
          selector: 'Literal[value=/^rgba?\\(/]',
          message: 'Colours live in src/ui/theme.ts only.',
        },
      ],
    },
  },
]);
