import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { User } from '../../users/entities/user.entity.js';
import { Role } from '../../users/enums/role.enum.js';
import { RolesGuard } from './roles.guard.js';

const contextFor = (user?: Partial<User>): ExecutionContext =>
  ({
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  }) as unknown as ExecutionContext;

describe('RolesGuard', () => {
  const reflector = { getAllAndOverride: vi.fn() };
  const guard = new RolesGuard(reflector as unknown as Reflector);

  beforeEach(() => vi.resetAllMocks());

  it('libera rota sem @Roles() para qualquer usuário logado', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    expect(guard.canActivate(contextFor({ role: Role.CUSTOMER }))).toBe(true);
  });

  it('libera o perfil exigido', () => {
    reflector.getAllAndOverride.mockReturnValue([Role.ADMIN]);
    expect(guard.canActivate(contextFor({ role: Role.ADMIN }))).toBe(true);
  });

  it('responde 403 para outro perfil', () => {
    reflector.getAllAndOverride.mockReturnValue([Role.ADMIN]);
    expect(() =>
      guard.canActivate(contextFor({ role: Role.CUSTOMER })),
    ).toThrow(ForbiddenException);
  });

  it('responde 403 sem usuário na requisição', () => {
    reflector.getAllAndOverride.mockReturnValue([Role.ADMIN]);
    expect(() => guard.canActivate(contextFor())).toThrow(ForbiddenException);
  });
});
