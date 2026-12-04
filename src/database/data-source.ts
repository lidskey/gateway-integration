// DataSource usado pela CLI do TypeORM (migrations).
// Roda sobre o código compilado (dist/), pois os decorators precisam do
// emitDecoratorMetadata do tsc. Use os scripts `npm run migration:*`.
import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { databaseOptions } from '../config/database.config.js';

export default new DataSource({
  ...databaseOptions(),
  synchronize: false,
  entities: [import.meta.dirname + '/../**/*.entity.js'],
  migrations: [import.meta.dirname + '/migrations/*.js'],
});
