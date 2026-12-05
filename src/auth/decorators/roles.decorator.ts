import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse } from '@nestjs/swagger';
import { errorExample } from '../../common/swagger/api-errors.decorator.js';
import { Role } from '../../users/enums/role.enum.js';

export const ROLES_KEY = 'roles';

/**
 * Restringe a rota (ou o controller) aos perfis informados. Também
 * documenta no Swagger o token exigido e o 403 com o perfil, então a
 * documentação acompanha a regra.
 */
export const Roles = (...roles: Role[]) =>
  applyDecorators(
    SetMetadata(ROLES_KEY, roles),
    ApiBearerAuth(),
    ApiForbiddenResponse({
      description: `Perfil exigido: ${roles.join(' ou ')}`,
      content: {
        'application/json': {
          example: errorExample(403, 'Acesso negado para este perfil'),
        },
      },
    }),
  );
