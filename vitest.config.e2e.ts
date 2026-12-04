import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    // Cadastro e login usam bcrypt de custo 12 (~0,5 s por hash).
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
