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
    // Os e2e fazem muitos logins seguidos do mesmo IP; o limite é testado
    // à parte em test/rate-limit.e2e-spec.ts.
    env: { AUTH_RATE_LIMIT: '1000' },
  },
});
