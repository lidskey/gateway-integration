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
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @IsOptional()
  @IsString()
  description?: string | null;

  /** Preço em centavos (ex.: 19990 = R$ 199,90). */
  @IsInt()
  @Min(0)
  priceCents: number;

  @IsOptional()
  @Matches(/^[A-Z]{3}$/, {
    message: 'currency deve ser um código ISO 4217, ex.: BRL',
  })
  currency?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
