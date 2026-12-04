import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';
import { GatewayAction } from '../gateway/gateway.client.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { ListTransactionsQueryDto } from './dto/list-transactions-query.dto.js';
import {
  TransactionPageResponseDto,
  TransactionResponseDto,
} from './dto/transaction-response.dto.js';
import { TransactionsService } from './transactions.service.js';

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  /** Só CUSTOMER compra, e sempre para si mesmo. */
  @ApiOperation({
    summary: '[CUSTOMER] Comprar curso',
    description:
      'Cria a transação e o pagamento no gateway. O comprador é o dono do token. Se o gateway falhar, responde 502 e a transação fica `failed`.',
  })
  @Post()
  @Roles(Role.CUSTOMER)
  async create(
    @Body() dto: CreateTransactionDto,
    @CurrentUser() user: User,
  ): Promise<TransactionResponseDto> {
    return TransactionResponseDto.from(
      await this.transactionsService.create({
        userId: user.id,
        courseId: dto.courseId,
        paymentMethod: dto.paymentMethod,
        installments: dto.installments,
      }),
    );
  }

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

  // Ações do admin sobre o pagamento. Sem webhook no gateway, aprovar e
  // recusar fazem o papel da confirmação do pagamento.

  /** PENDING → PAID. */
  @ApiOperation({
    summary: '[ADMIN] Aprovar pagamento',
    description:
      'pending → paid. Substitui o webhook de confirmação, que o gateway não oferece. 409 se a transação não estiver pending.',
  })
  @Post(':id/approve')
  @Roles(Role.ADMIN)
  @HttpCode(200)
  approve(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransactionResponseDto> {
    return this.runAction(id, 'approve');
  }

  /** PENDING → FAILED. */
  @ApiOperation({
    summary: '[ADMIN] Recusar pagamento',
    description: 'pending → failed. 409 se a transação não estiver pending.',
  })
  @Post(':id/decline')
  @Roles(Role.ADMIN)
  @HttpCode(200)
  decline(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransactionResponseDto> {
    return this.runAction(id, 'decline');
  }

  /** PENDING → CANCELED. */
  @ApiOperation({
    summary: '[ADMIN] Cancelar pagamento',
    description: 'pending → canceled. 409 se a transação não estiver pending.',
  })
  @Post(':id/cancel')
  @Roles(Role.ADMIN)
  @HttpCode(200)
  cancel(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransactionResponseDto> {
    return this.runAction(id, 'cancel');
  }

  /** PAID → REFUNDED. */
  @ApiOperation({
    summary: '[ADMIN] Estornar pagamento',
    description: 'paid → refunded. 409 se a transação não estiver paid.',
  })
  @Post(':id/refund')
  @Roles(Role.ADMIN)
  @HttpCode(200)
  refund(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransactionResponseDto> {
    return this.runAction(id, 'refund');
  }

  private async runAction(
    id: string,
    action: GatewayAction,
  ): Promise<TransactionResponseDto> {
    return TransactionResponseDto.from(
      await this.transactionsService.runPaymentAction(id, action),
    );
  }
}
