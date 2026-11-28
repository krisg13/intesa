import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

// One build serves GitHub Pages (under /intesa/), the phone shells (from the app bundle) and local preview,
// so every path in the output is relative.
export default defineConfig({
  base: './',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: { target: 'es2022', sourcemap: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
