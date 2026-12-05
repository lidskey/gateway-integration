import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
} from '@nestjs/common';
import { ApiErrors } from '../common/swagger/api-errors.decorator.js';
import { ApiOperation } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UserResponseDto } from './dto/user-response.dto.js';
import { Role } from './enums/role.enum.js';
import { UsersService } from './users.service.js';

// Gestão de usuários: só ADMIN. Clientes se cadastram por POST /auth/register.
@Roles(Role.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @ApiErrors({ 401: true })
  @ApiOperation({ summary: '[ADMIN] Listar usuários' })
  @Get()
  async findAll(): Promise<UserResponseDto[]> {
    return (await this.usersService.findAll()).map((item) =>
      UserResponseDto.from(item),
    );
  }

  @ApiErrors({
    400: 'Validation failed (numeric string is expected)',
    401: true,
    404: 'Usuário 99 não encontrado',
  })
  @ApiOperation({ summary: '[ADMIN] Ver usuário' })
  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<UserResponseDto> {
    return UserResponseDto.from(await this.usersService.findOne(id));
  }

  @ApiErrors({
    400: 'email must be an email',
    401: true,
    404: 'Usuário 99 não encontrado',
    409: 'E-mail já cadastrado',
  })
  @ApiOperation({
    summary: '[ADMIN] Editar usuário',
    description: 'Altera nome e e-mail. O perfil não muda por aqui.',
  })
  @Patch(':id')
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateUserDto,
  ): Promise<UserResponseDto> {
    return UserResponseDto.from(await this.usersService.update(id, dto));
  }

  @ApiErrors({
    400: 'Validation failed (numeric string is expected)',
    401: true,
    404: 'Usuário 99 não encontrado',
    409: 'Usuário possui transações e não pode ser removido',
  })
  @ApiOperation({
    summary: '[ADMIN] Remover usuário',
    description: 'Responde 409 se o usuário tiver transações.',
  })
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseIntPipe) id: number): Promise<void> {
    await this.usersService.remove(id);
  }
}
