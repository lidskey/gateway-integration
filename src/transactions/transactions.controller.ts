import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { ApiErrors } from '../common/swagger/api-errors.decorator.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';
import { AdminPaymentAction } from './payment-rules.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { ListTransactionsQueryDto } from './dto/list-transactions-query.dto.js';
import {
  TransactionPageResponseDto,
  TransactionResponseDto,
} from './dto/transaction-response.dto.js';
import { TransactionsService } from './transactions.service.js';

/** Formato aceito no header Idempotency-Key (ex.: um UUID). */
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_.:-]{1,64}$/;

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  /** Só CUSTOMER compra, e sempre para si mesmo. */
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'Opcional, recomendado. Até 64 caracteres (letras, números, `_`, `-`, `.`, `:`), ex.: um UUID gerado pelo cliente. Repetir a compra com a mesma chave devolve a transação original (200, header `Idempotent-Replayed: true`) sem criar outro pagamento.',
    example: '8f14e45f-ceea-467a-9575-6d3c4f1b2a90',
  })
  @ApiResponse({
    status: 200,
    description:
      'Compra repetida com a mesma Idempotency-Key: devolve a transação original, sem novo pagamento',
    type: TransactionResponseDto,
  })
  @ApiErrors({
    400: 'Parcelamento disponível apenas para cartão de crédito',
    401: true,
    404: 'Usuário ou curso não encontrado',
    409: 'A compra com esta Idempotency-Key ainda está em processamento; tente de novo em instantes',
    422: 'Idempotency-Key já usada em outra compra; gere uma chave nova',
  })
  @ApiResponse({
    status: 502,
    description:
      'Gateway fora do ar ou com erro: a transação fica registrada como failed, com o motivo',
    content: {
      'application/json': {
        example: {
          statusCode: 502,
          error: 'Bad Gateway',
          message:
            'Não foi possível processar o pagamento no gateway; a transação foi registrada como falha',
          transactionId: '1130c2e8-2211-4ca9-a472-52b04105b4c2',
        },
      },
    },
  })
  @ApiOperation({
    summary: '[CUSTOMER] Comprar curso',
    description:
      'Cria a transação e o pagamento no gateway. O comprador é o dono do token. Se o gateway falhar, responde 502 e a transação fica `failed`. Com o header `Idempotency-Key`, repetir o pedido não cobra de novo.',
  })
  @Post()
  @Roles(Role.CUSTOMER)
  async create(
    @Body() dto: CreateTransactionDto,
    @CurrentUser() user: User,
    @Res({ passthrough: true }) res: Response,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<TransactionResponseDto> {
    if (idempotencyKey !== undefined && !IDEMPOTENCY_KEY.test(idempotencyKey)) {
      throw new BadRequestException(
        'Idempotency-Key deve ter de 1 a 64 caracteres: letras, números, _ - . :',
      );
    }
    const { transaction, replayed } = await this.transactionsService.purchase({
      userId: user.id,
      courseId: dto.courseId,
      paymentMethod: dto.paymentMethod,
      installments: dto.installments,
      idempotencyKey,
    });
    if (replayed) {
      res.status(200).setHeader('Idempotent-Replayed', 'true');
    }
    return TransactionResponseDto.from(transaction);
  }

  @ApiErrors({ 400: 'limit must not be greater than 100', 401: true })
  @ApiOperation({
    summary: '[CUSTOMER, ADMIN] Listar transações',
    description:
      'CUSTOMER vê só as próprias (o filtro `userId` é ignorado). ADMIN vê todas e pode filtrar por `userId`.',
  })
  @Get()
  @ApiBearerAuth()
  async findAll(
    @Query() query: ListTransactionsQueryDto,
    @CurrentUser() user: User,
  ): Promise<TransactionPageResponseDto> {
    const page = await this.transactionsService.findPage(query, user);
    return {
      data: page.items.map((item) => TransactionResponseDto.from(item)),
      nextCursor: page.nextCursor,
    };
  }

  @ApiErrors({
    400: 'Validation failed (uuid is expected)',
    401: true,
    404: 'Transação 1130c2e8-2211-4ca9-a472-52b04105b4c2 não encontrada',
  })
  @ApiOperation({
    summary: '[CUSTOMER, ADMIN] Ver transação',
    description:
      'CUSTOMER só vê as próprias: transação de outra pessoa responde 404.',
  })
  @Get(':id')
  @ApiBearerAuth()
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<TransactionResponseDto> {
    return TransactionResponseDto.from(
      await this.transactionsService.findOne(id, user),
    );
  }

  // Ações do admin sobre o pagamento. Aprovar e recusar não estão aqui:
  // chegam pelo webhook do gateway (POST /webhooks/gateway).

  /** PENDING → CANCELED. */
  @ApiErrors({
    400: 'Validation failed (uuid is expected)',
    401: true,
    404: 'Transação não encontrada',
    409: 'Não é possível cancelar uma transação com status paid',
    502: 'Não foi possível cancelar o pagamento no gateway; nada foi alterado',
  })
  @ApiOperation({
    summary: '[ADMIN] Cancelar pagamento',
    description: 'pending → canceled. 409 se a transação não estiver pending.',
  })
  @Post(':id/cancel')
  @Roles(Role.ADMIN)
  @HttpCode(200)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: User,
    @Ip() ip: string,
  ): Promise<TransactionResponseDto> {
    return this.runAction(id, 'cancel', admin, ip);
  }

  /** PAID → REFUNDED. */
  @ApiErrors({
    400: 'Validation failed (uuid is expected)',
    401: true,
    404: 'Transação não encontrada',
    409: 'Não é possível estornar uma transação com status pending',
    502: 'Não foi possível estornar o pagamento no gateway; nada foi alterado',
  })
  @ApiOperation({
    summary: '[ADMIN] Estornar pagamento',
    description: 'paid → refunded. 409 se a transação não estiver paid.',
  })
  @Post(':id/refund')
  @Roles(Role.ADMIN)
  @HttpCode(200)
  refund(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() admin: User,
    @Ip() ip: string,
  ): Promise<TransactionResponseDto> {
    return this.runAction(id, 'refund', admin, ip);
  }

  private async runAction(
    id: string,
    action: AdminPaymentAction,
    admin: User,
    ip: string,
  ): Promise<TransactionResponseDto> {
    return TransactionResponseDto.from(
      await this.transactionsService.runPaymentAction(id, action, admin, ip),
    );
  }
}
