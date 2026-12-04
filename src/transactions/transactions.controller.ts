import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';
import { CreateTransactionDto } from './dto/create-transaction.dto.js';
import { ListTransactionsQueryDto } from './dto/list-transactions-query.dto.js';
import {
  TransactionPageResponseDto,
  TransactionResponseDto,
} from './dto/transaction-response.dto.js';
import { TransactionsService } from './transactions.service.js';

@ApiBearerAuth()
@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  /** Só CUSTOMER compra, e sempre para si mesmo. */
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

  @Get()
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

  @Get(':id')
  async findOne(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: User,
  ): Promise<TransactionResponseDto> {
    return TransactionResponseDto.from(
      await this.transactionsService.findOne(id, user),
    );
  }
}
