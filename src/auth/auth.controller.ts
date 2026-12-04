import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { AuthService } from './auth.service.js';
import { Public } from './decorators/public.decorator.js';
import { AccessTokenResponseDto } from './dto/access-token-response.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterResponseDto } from './dto/register-response.dto.js';
import { RegisterDto } from './dto/register.dto.js';

@Public()
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * Sempre cria um CUSTOMER (um `role` no body é ignorado) e já devolve o
   * token, para o cliente novo poder comprar sem chamar o login.
   */
  @ApiOperation({
    summary: '[Público] Cadastrar cliente',
    description:
      'Cria um CUSTOMER (um `role` no body é ignorado) e já devolve o token de acesso.',
  })
  @Post('register')
  register(@Body() dto: RegisterDto): Promise<RegisterResponseDto> {
    return this.authService.register(dto);
  }

  // 200, não 201: o login não cria um recurso.
  @ApiOperation({
    summary: '[Público] Login',
    description: 'Devolve o token de acesso (JWT, expira em 1h).',
  })
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto): Promise<AccessTokenResponseDto> {
    return this.authService.login(dto);
  }
}
