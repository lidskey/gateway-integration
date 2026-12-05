import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { AuditAction } from '../audit/audit-action.enum.js';
import { AuditService } from '../audit/audit.service.js';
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
    private readonly audit: AuditService,
  ) {}

  async register(dto: RegisterDto, ip?: string): Promise<RegisterResponseDto> {
    const user = await this.users.create({
      name: dto.name,
      email: dto.email,
      passwordHash: await bcrypt.hash(dto.password, BCRYPT_ROUNDS),
      role: Role.CUSTOMER, // dto.role é ignorado de propósito
    });
    await this.audit.record({
      action: AuditAction.USER_REGISTERED,
      actor: user,
      resourceType: 'user',
      resourceId: user.id,
      ip,
    });
    const { accessToken, tokenType } = await this.issueToken(user);
    return { user: UserResponseDto.from(user), accessToken, tokenType };
  }

  async login(dto: LoginDto, ip?: string): Promise<AccessTokenResponseDto> {
    const found = await this.users.findCredentials(dto.email);
    const valid = await bcrypt.compare(
      dto.password,
      found?.passwordHash ?? this.dummyHash,
    );
    if (!found || !valid) {
      // Sem o e-mail digitado (dado pessoal); com a conta-alvo, se existir.
      await this.audit.record({
        action: AuditAction.LOGIN_FAILED,
        resourceType: found ? 'user' : undefined,
        resourceId: found?.user.id,
        ip,
      });
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    await this.audit.record({
      action: AuditAction.LOGIN_SUCCESS,
      actor: found.user,
      resourceType: 'user',
      resourceId: found.user.id,
      ip,
    });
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
