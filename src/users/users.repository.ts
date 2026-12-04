import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity.js';

export type CreateUserData = Pick<
  User,
  'name' | 'email' | 'passwordHash' | 'role'
>;
export type UpdateUserData = Partial<Pick<User, 'name' | 'email'>>;

export interface UserCredentials {
  user: User;
  passwordHash: string;
}

@Injectable()
export class UsersRepository {
  constructor(
    @InjectRepository(User)
    private readonly repo: Repository<User>,
  ) {}

  async insert(data: CreateUserData): Promise<User> {
    const { id } = await this.repo.save(this.repo.create(data));
    // Relê do banco: o objeto salvo ainda traria o passwordHash.
    return (await this.findById(id))!;
  }

  /** Único ponto que lê o hash da senha; o resto do código recebe User sem ele. */
  async findCredentials(email: string): Promise<UserCredentials | null> {
    const row = await this.repo
      .createQueryBuilder('u')
      .addSelect('u.passwordHash')
      .where('u.email = :email', { email })
      .getOne();
    if (!row) return null;
    const { passwordHash, ...user } = row;
    return { user: user as User, passwordHash };
  }

  findAll(): Promise<User[]> {
    return this.repo.find({ order: { id: 'ASC' } });
  }

  findById(id: number): Promise<User | null> {
    return this.repo.findOneBy({ id });
  }

  /** Retorna false se o usuário não existe. */
  async update(id: number, data: UpdateUserData): Promise<boolean> {
    const result = await this.repo.update({ id }, data);
    return (result.affected ?? 0) > 0;
  }

  /** Retorna false se o usuário não existe. */
  async delete(id: number): Promise<boolean> {
    const result = await this.repo.delete({ id });
    return (result.affected ?? 0) > 0;
  }
}
