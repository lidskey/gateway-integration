import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  isReferencedRowViolation,
  isUniqueViolation,
} from '../common/database/mysql-errors.js';
import { User } from './entities/user.entity.js';
import {
  CreateUserData,
  UpdateUserData,
  UserCredentials,
  UsersRepository,
} from './users.repository.js';

@Injectable()
export class UsersService {
  constructor(private readonly users: UsersRepository) {}

  async create(data: CreateUserData): Promise<User> {
    try {
      return await this.users.insert(data);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('E-mail já cadastrado');
      }
      throw error;
    }
  }

  findCredentials(email: string): Promise<UserCredentials | null> {
    return this.users.findCredentials(email);
  }

  /** Como findOne, mas devolve null em vez de lançar 404. */
  findById(id: number): Promise<User | null> {
    return this.users.findById(id);
  }

  findAll(): Promise<User[]> {
    return this.users.findAll();
  }

  async findOne(id: number): Promise<User> {
    const user = await this.users.findById(id);
    if (!user) throw new NotFoundException(`Usuário ${id} não encontrado`);
    return user;
  }

  async update(id: number, data: UpdateUserData): Promise<User> {
    if (Object.keys(data).length > 0) {
      try {
        if (!(await this.users.update(id, data))) {
          throw new NotFoundException(`Usuário ${id} não encontrado`);
        }
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new ConflictException('E-mail já cadastrado');
        }
        throw error;
      }
    }
    return this.findOne(id);
  }

  async remove(id: number): Promise<void> {
    try {
      if (!(await this.users.delete(id))) {
        throw new NotFoundException(`Usuário ${id} não encontrado`);
      }
    } catch (error) {
      if (isReferencedRowViolation(error)) {
        throw new ConflictException(
          'Usuário possui transações e não pode ser removido',
        );
      }
      throw error;
    }
  }
}
