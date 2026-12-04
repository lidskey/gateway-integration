import { registerAs } from '@nestjs/config';
import type { DataSourceOptions } from 'typeorm';

export const databaseOptions = (): DataSourceOptions => ({
  type: 'mysql',
  host: process.env.DB_HOST ?? 'localhost',
  port: Number(process.env.DB_PORT ?? 3306),
  username: process.env.DB_USERNAME ?? 'root',
  password: process.env.DB_PASSWORD ?? 'root',
  database: process.env.DB_DATABASE ?? 'gateway_integration',
  // Nunca habilite em produção: use migrations.
  synchronize: process.env.DB_SYNCHRONIZE === 'true',
  logging: process.env.DB_LOGGING === 'true',
  charset: 'utf8mb4',
  timezone: 'Z',
  extra: {
    // Só para desenvolvimento local (MySQL em localhost/Docker, sem TLS).
    // Em produção conecte com TLS e mantenha false.
    allowPublicKeyRetrieval:
      process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
  },
});

export default registerAs('database', databaseOptions);
