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
import { ApiErrors } from '../common/swagger/api-errors.decorator.js';
import { ApiOperation } from '@nestjs/swagger';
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

  @ApiErrors({ 400: 'priceCents must be an integer number', 401: true })
  @ApiOperation({ summary: '[ADMIN] Criar curso' })
  @Post()
  @Roles(Role.ADMIN)
  async create(@Body() dto: CreateCourseDto): Promise<CourseResponseDto> {
    return CourseResponseDto.from(await this.coursesService.create(dto));
  }

  /** Catálogo: público. */
  @ApiErrors({ 400: 'active must be a boolean value' })
  @ApiOperation({ summary: '[Público] Listar cursos' })
  @Get()
  @Public()
  async findAll(
    @Query() query: ListCoursesQueryDto,
  ): Promise<CourseResponseDto[]> {
    return (await this.coursesService.findAll(query)).map((item) =>
      CourseResponseDto.from(item),
    );
  }

  @ApiErrors({
    400: 'Validation failed (numeric string is expected)',
    404: 'Curso 99 não encontrado',
  })
  @ApiOperation({ summary: '[Público] Ver curso' })
  @Get(':id')
  @Public()
  async findOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<CourseResponseDto> {
    return CourseResponseDto.from(await this.coursesService.findOne(id));
  }

  /** Para tirar um curso de venda use { "active": false }. */
  @ApiErrors({
    400: 'priceCents must not be less than 0',
    401: true,
    404: 'Curso 99 não encontrado',
  })
  @ApiOperation({
    summary: '[ADMIN] Editar curso',
    description: 'Para tirar um curso de venda, envie `{ "active": false }`.',
  })
  @Patch(':id')
  @Roles(Role.ADMIN)
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateCourseDto,
  ): Promise<CourseResponseDto> {
    return CourseResponseDto.from(await this.coursesService.update(id, dto));
  }
}
