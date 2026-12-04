import { Course } from '../entities/course.entity.js';

export class CourseResponseDto {
  id: number;
  title: string;
  description: string | null;
  priceCents: number;
  currency: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;

  static from(course: Course): CourseResponseDto {
    return {
      id: course.id,
      title: course.title,
      description: course.description,
      priceCents: course.priceCents,
      currency: course.currency,
      active: course.active,
      createdAt: course.createdAt,
      updatedAt: course.updatedAt,
    };
  }
}
