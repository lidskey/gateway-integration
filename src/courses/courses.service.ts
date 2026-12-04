import { Injectable, NotFoundException } from '@nestjs/common';
import {
  CoursesRepository,
  CreateCourseData,
  UpdateCourseData,
} from './courses.repository.js';
import { Course } from './entities/course.entity.js';

@Injectable()
export class CoursesService {
  constructor(private readonly courses: CoursesRepository) {}

  create(data: CreateCourseData): Promise<Course> {
    return this.courses.insert(data);
  }

  findAll(filter: { active?: boolean } = {}): Promise<Course[]> {
    return this.courses.findAll(filter);
  }

  async findOne(id: number): Promise<Course> {
    const course = await this.courses.findById(id);
    if (!course) throw new NotFoundException(`Curso ${id} não encontrado`);
    return course;
  }

  async update(id: number, data: UpdateCourseData): Promise<Course> {
    if (
      Object.keys(data).length > 0 &&
      !(await this.courses.update(id, data))
    ) {
      throw new NotFoundException(`Curso ${id} não encontrado`);
    }
    return this.findOne(id);
  }
}
