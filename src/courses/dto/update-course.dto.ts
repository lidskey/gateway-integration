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
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title?: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(0)
  priceCents?: number;

  @ValidateIf((_, value) => value !== undefined)
  @Matches(/^[A-Z]{3}$/, {
    message: 'currency deve ser um código ISO 4217, ex.: BRL',
  })
  currency?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  active?: boolean;
}
