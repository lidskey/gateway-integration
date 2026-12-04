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

  @ApiOperation({ summary: '[ADMIN] Listar usuários' })
  @Get()
  async findAll(): Promise<UserResponseDto[]> {
    return (await this.usersService.findAll()).map((item) =>
      UserResponseDto.from(item),
    );
  }

  @ApiOperation({ summary: '[ADMIN] Ver usuário' })
  @Get(':id')
  async findOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<UserResponseDto> {
    return UserResponseDto.from(await this.usersService.findOne(id));
  }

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
