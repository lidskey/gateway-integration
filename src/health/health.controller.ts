import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { Public } from '../auth/decorators/public.decorator.js';

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @ApiResponse({
    status: 503,
    description: 'Banco de dados indisponível',
    content: {
      'application/json': { example: { status: 'error', database: 'down' } },
    },
  })
  @ApiOperation({
    summary: '[Público] Saúde da API',
    description: 'Verifica se a API e o banco estão respondendo.',
  })
  @Get()
  async check() {
    try {
      await this.dataSource.query('SELECT 1');
    } catch {
      throw new ServiceUnavailableException({
        status: 'error',
        database: 'down',
      });
    }
    return { status: 'ok', database: 'up' };
  }
}
