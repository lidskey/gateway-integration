import { User } from '../entities/user.entity.js';
import { Role } from '../enums/role.enum.js';

export class UserResponseDto {
  /** @example 2 */
  id: number;
  /** @example 'Ana Souza' */
  name: string;
  /** @example 'ana@email.com' */
  email: string;
  /** @example 'CUSTOMER' */
  role: Role;
  /** @example '2026-12-04T20:00:00.000Z' */
  createdAt: Date;
  /** @example '2026-12-04T20:00:00.000Z' */
  updatedAt: Date;

  static from(user: User): UserResponseDto {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
