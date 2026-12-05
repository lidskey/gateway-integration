import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { TransactionsModule } from '../transactions/transactions.module.js';
import { WebhooksController } from './webhooks.controller.js';
import { WebhookSignatureGuard } from './webhook-signature.guard.js';

@Module({
  imports: [AuditModule, TransactionsModule],
  controllers: [WebhooksController],
  providers: [WebhookSignatureGuard],
})
export class WebhooksModule {}
