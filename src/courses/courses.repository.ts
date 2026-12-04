import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Course } from './entities/course.entity.js';

export type CreateCourseData = Pick<Course, 'title' | 'priceCents'> &
  Partial<Pick<Course, 'description' | 'currency' | 'active'>>;
export type UpdateCourseData = Partial<CreateCourseData>;

@Injectable()
export class CoursesRepository {
  constructor(
    @InjectRepository(Course)
    private readonly repo: Repository<Course>,
  ) {}

  insert(data: CreateCourseData): Promise<Course> {
    return this.repo.save(this.repo.create(data));
  }

  findAll(filter: { active?: boolean }): Promise<Course[]> {
    return this.repo.find({
      where: filter.active === undefined ? {} : { active: filter.active },
      order: { id: 'ASC' },
    });
  }

  findById(id: number): Promise<Course | null> {
    return this.repo.findOneBy({ id });
  }

  /** Retorna false se o curso não existe. */
  async update(id: number, data: UpdateCourseData): Promise<boolean> {
    const result = await this.repo.update({ id }, data);
    return (result.affected ?? 0) > 0;
  }
}
