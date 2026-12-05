import { Course } from '../entities/course.entity.js';

export class CourseResponseDto {
  /** @example 1 */
  id: number;
  /** @example 'NestJS do zero' */
  title: string;
  /** @example 'Curso completo de NestJS com TypeScript' */
  description: string | null;
  /** @example 19990 */
  priceCents: number;
  /** @example 'BRL' */
  currency: string;
  /** @example true */
  active: boolean;
  /** @example '2026-12-04T20:00:00.000Z' */
  createdAt: Date;
  /** @example '2026-12-04T20:00:00.000Z' */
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
