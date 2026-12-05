/// <reference types="vite/client" />
import { Role } from '../users/enums/role.enum.js';
import { IS_PUBLIC_KEY } from './decorators/public.decorator.js';
import { ROLES_KEY } from './decorators/roles.decorator.js';

// Chaves de metadata do Nest (@Get/@Controller) e do Swagger (@ApiOperation).
// Os pacotes não exportam essas constantes.
const PATH_METADATA = 'path';
const API_OPERATION = 'swagger/apiOperation';
const API_RESPONSE = 'swagger/apiResponse';

// Todos os controllers da aplicação, inclusive os que forem criados depois.
const modules = import.meta.glob<Record<string, unknown>>(
  '../**/*.controller.ts',
  { eager: true },
);

type Handler = (...args: unknown[]) => unknown;

/** Perfil que a rota realmente exige, lido dos decorators @Public e @Roles. */
function expectedAccess(controller: Handler, handler: Handler): string {
  const isPublic =
    Reflect.getMetadata(IS_PUBLIC_KEY, handler) ??
    Reflect.getMetadata(IS_PUBLIC_KEY, controller);
  if (isPublic) return 'Público';
  const roles: Role[] | undefined =
    Reflect.getMetadata(ROLES_KEY, handler) ??
    Reflect.getMetadata(ROLES_KEY, controller);
  return (roles ?? [Role.CUSTOMER, Role.ADMIN]).join(', ');
}

const routes = Object.values(modules)
  .flatMap((exports) => Object.values(exports))
  .filter(
    (value): value is Handler =>
      typeof value === 'function' && Reflect.hasMetadata(PATH_METADATA, value),
  )
  .flatMap((controller) => {
    const proto = controller.prototype as Record<string, Handler>;
    return Object.getOwnPropertyNames(proto)
      .filter(
        (name) =>
          name !== 'constructor' &&
          Reflect.hasMetadata(PATH_METADATA, proto[name]),
      )
      .map((name) => ({
        route: `${controller.name}.${name}`,
        controller,
        handler: proto[name],
      }));
  });

describe('Perfil exigido na documentação do Swagger', () => {
  it('encontra as rotas da aplicação', () => {
    expect(routes.length).toBeGreaterThan(10);
  });

  it.each(routes)(
    '$route: o resumo mostra o perfil real',
    ({ controller, handler }) => {
      const operation = Reflect.getMetadata(API_OPERATION, handler);
      expect(operation?.summary).toMatch(
        new RegExp(`^\\[${expectedAccess(controller, handler)}\\] `),
      );
    },
  );

  it.each(routes)(
    '$route: rota protegida documenta o 401',
    ({ controller, handler }) => {
      if (expectedAccess(controller, handler) === 'Público') return;
      const responses = Reflect.getMetadata(API_RESPONSE, handler) ?? {};
      expect(Object.keys(responses)).toContain('401');
    },
  );
});
