import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

// ValidateIf: o campo pode ser omitido, mas não enviado como null.
// description é a exceção: null limpa a descrição.
export class UpdateCourseDto {
  /** @example 'NestJS do zero ao avançado' */
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  /** @example 'Curso completo de NestJS com TypeScript' */
  @IsOptional()
  @IsString()
  description?: string | null;

  /** @example 24990 */
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  priceCents?: number;

  /** @example 'BRL' */
  @ValidateIf((_, value) => value !== undefined)
  @Matches(/^[A-Z]{3}$/, {
    message: 'currency deve ser um código ISO 4217, ex.: BRL',
  })
  currency?: string;

  /** @example false */
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  active?: boolean;
}
