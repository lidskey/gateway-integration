import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiHeader, ApiOperation } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator.js';
import { ApiErrors } from '../common/swagger/api-errors.decorator.js';
import { WEBHOOK_SIGNATURE_HEADER } from '../gateway/webhook-signature.js';
import { TransactionsService } from '../transactions/transactions.service.js';
import { GatewayWebhookDto } from './dto/gateway-webhook.dto.js';
import { WebhookResponseDto } from './dto/webhook-response.dto.js';
import { WebhookSignatureGuard } from './webhook-signature.guard.js';

/** Recebe os avisos do gateway. Público, mas exige assinatura HMAC. */
@Public()
@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @ApiHeader({
    name: WEBHOOK_SIGNATURE_HEADER,
    required: true,
    description:
      '`sha256=<hex>`: HMAC-SHA256 do corpo cru da requisição, com a chave `WEBHOOK_SECRET`.',
    example:
      'sha256=5d41402abc4b2a76b9719d911017c592ae7e4b8d6e1e2c3a9b1f0c7d8e9f0a1b',
  })
  @ApiErrors({
    400: 'status must be one of the following values: approved, declined',
    401: 'Assinatura do webhook inválida',
    404: 'Pagamento payments_2cafa2acd664fc34 não encontrado',
    409: 'Transação 1130c2e8-2211-4ca9-a472-52b04105b4c2 está canceled; o aviso approved foi ignorado',
  })
  @ApiOperation({
    summary: '[Público] Webhook de pagamento do gateway',
    description:
      'O gateway avisa que o pagamento foi aprovado ou recusado: pending → paid ou pending → failed. Exige o header de assinatura. Aviso repetido responde 200 com `changed: false` e não altera nada. Em staging, quem envia é o simulador da própria API (`PAYMENT_AUTO_CONFIRM=true`).',
  })
  @Post('gateway')
  @HttpCode(200)
  @UseGuards(WebhookSignatureGuard)
  async gateway(@Body() dto: GatewayWebhookDto): Promise<WebhookResponseDto> {
    const { transaction, changed } =
      await this.transactionsService.applyWebhook(dto.paymentId, dto.status);
    return {
      transactionId: transaction.id,
      status: transaction.status,
      changed,
    };
  }
}
