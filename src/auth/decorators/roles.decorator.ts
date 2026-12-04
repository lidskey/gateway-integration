import { SetMetadata } from '@nestjs/common';
import { Role } from '../../users/enums/role.enum.js';

export const ROLES_KEY = 'roles';

/** Restringe a rota (ou o controller) aos perfis informados. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
