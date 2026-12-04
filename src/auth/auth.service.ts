import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { User } from '../users/entities/user.entity.js';
import { UserResponseDto } from '../users/dto/user-response.dto.js';
import { Role } from '../users/enums/role.enum.js';
import { UsersService } from '../users/users.service.js';
import { BCRYPT_ROUNDS, JwtPayload } from './auth.constants.js';
import { AccessTokenResponseDto } from './dto/access-token-response.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RegisterResponseDto } from './dto/register-response.dto.js';
import { RegisterDto } from './dto/register.dto.js';

const INVALID_CREDENTIALS = 'E-mail ou senha inválidos';

@Injectable()
export class AuthService {
  /**
   * Comparado quando o e-mail não existe, para que a resposta leve o mesmo
   * tempo de uma senha errada e não revele quais e-mails estão cadastrados.
   */
  private readonly dummyHash = bcrypt.hashSync('dummy-password', BCRYPT_ROUNDS);

  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto): Promise<RegisterResponseDto> {
    const user = await this.users.create({
      name: dto.name,
      email: dto.email,
      passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
      role: Role.CUSTOMER, // dto.role é ignorado de propósito
    });
    const { accessToken, tokenType } = await this.issueToken(user);
    return { user: UserResponseDto.from(user), accessToken, tokenType };
  }

  async login(dto: LoginDto): Promise<AccessTokenResponseDto> {
    const found = await this.users.findCredentials(dto.email);
    const valid = await bcrypt.compare(
      dto.password,
      found?.passwordHash ?? this.dummyHash,
    );
    if (!found || !valid) throw new UnauthorizedException(INVALID_CREDENTIALS);

    return this.issueToken(found.user);
  }

  private async issueToken(user: User): Promise<AccessTokenResponseDto> {
    const payload: JwtPayload = { sub: String(user.id), role: user.role };
    return {
      accessToken: await this.jwt.signAsync(payload),
      tokenType: 'Bearer',
    };
  }
}
