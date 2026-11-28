import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

/**
 * Only the pure modules run here (src/**\/logic, src/ui/theme.test.ts): no React, no native,
 * no jsdom. The wire codec reads the golden fixtures straight from ../fixtures — never copied.
 */
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { environment: 'node', include: ['src/**/*.test.ts'], reporters: 'dot' },
});
