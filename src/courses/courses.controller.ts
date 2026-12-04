import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { Role } from '../users/enums/role.enum.js';
import { CoursesService } from './courses.service.js';
import { CourseResponseDto } from './dto/course-response.dto.js';
import { CreateCourseDto } from './dto/create-course.dto.js';
import { ListCoursesQueryDto } from './dto/list-courses-query.dto.js';
import { UpdateCourseDto } from './dto/update-course.dto.js';

@Controller('courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Post()
  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  async create(@Body() dto: CreateCourseDto): Promise<CourseResponseDto> {
    return CourseResponseDto.from(await this.coursesService.create(dto));
  }

  /** Catálogo: público. */
  @Get()
  @Public()
  async findAll(
    @Query() query: ListCoursesQueryDto,
  ): Promise<CourseResponseDto[]> {
    return (await this.coursesService.findAll(query)).map((item) =>
      CourseResponseDto.from(item),
    );
  }

  @Get(':id')
  @Public()
  async findOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<CourseResponseDto> {
    return CourseResponseDto.from(await this.coursesService.findOne(id));
  }

  /** Para tirar um curso de venda use { "active": false }. */
  @Patch(':id')
  @ApiBearerAuth()
  @Roles(Role.ADMIN)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCourseDto,
  ): Promise<CourseResponseDto> {
    return CourseResponseDto.from(await this.coursesService.update(id, dto));
  }
}
