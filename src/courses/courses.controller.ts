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

  @ApiOperation({ summary: '[ADMIN] Criar curso' })
  @Post()
  @Roles(Role.ADMIN)
  async create(@Body() dto: CreateCourseDto): Promise<CourseResponseDto> {
    return CourseResponseDto.from(await this.coursesService.create(dto));
  }

  /** Catálogo: público. */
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

  @ApiOperation({ summary: '[Público] Ver curso' })
  @Get(':id')
  @Public()
  async findOne(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<CourseResponseDto> {
    return CourseResponseDto.from(await this.coursesService.findOne(id));
  }

  /** Para tirar um curso de venda use { "active": false }. */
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
