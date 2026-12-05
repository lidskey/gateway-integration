import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateCourseDto {
  /** @example 'NestJS do zero' */
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  /** @example 'Curso completo de NestJS com TypeScript' */
  @IsOptional()
  @IsString()
  description?: string | null;

  /**
   * Preço em centavos (ex.: 19990 = R$ 199,90).
   * @example 19990
   */
  @IsInt()
  @Min(0)
  priceCents: number;

  /** @example 'BRL' */
  @IsOptional()
  @Matches(/^[A-Z]{3}$/, {
    message: 'currency deve ser um código ISO 4217, ex.: BRL',
  })
  currency?: string;

  /** @example true */
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
