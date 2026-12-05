import {
  Body,
  Controller,
  HttpCode,
  Ip,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { ApiErrors } from '../common/swagger/api-errors.decorator.js';
import { ApiOperation } from '@nestjs/swagger';
import { AuthService } from './auth.service.js';
import { Public } from './decorators/public.decorator.js';
import { AccessTokenResponseDto } from './dto/access-token-response.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterResponseDto } from './dto/register-response.dto.js';
import { RegisterDto } from './dto/register.dto.js';

@Public()
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * Sempre cria um CUSTOMER (um `role` no body é ignorado) e já devolve o
   * token, para o cliente novo poder comprar sem chamar o login.
   */
  @ApiErrors({
    400: 'password must be longer than or equal to 8 characters',
    409: 'E-mail já cadastrado',
    429: 'Muitas tentativas; aguarde um minuto e tente de novo',
  })
  @ApiOperation({
    summary: '[Público] Cadastrar cliente',
    description:
      'Cria um CUSTOMER (um `role` no body é ignorado) e já devolve o token de acesso.',
  })
  @Post('register')
  register(
    @Body() dto: RegisterDto,
    @Ip() ip: string,
  ): Promise<RegisterResponseDto> {
    return this.authService.register(dto, ip);
  }

  // 200, não 201: o login não cria um recurso.
  @ApiErrors({
    400: 'email must be an email',
    401: 'E-mail ou senha inválidos',
    429: 'Muitas tentativas; aguarde um minuto e tente de novo',
  })
  @ApiOperation({
    summary: '[Público] Login',
    description: 'Devolve o token de acesso (JWT, expira em 1h).',
  })
  @Post('login')
  @HttpCode(200)
  login(
    @Body() dto: LoginDto,
    @Ip() ip: string,
  ): Promise<AccessTokenResponseDto> {
    return this.authService.login(dto, ip);
  }
}
