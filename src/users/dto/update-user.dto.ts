import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

// ValidateIf em vez de IsOptional: o campo pode ser omitido, mas não enviado como null.
export class UpdateUserDto {
  /** @example 'Ana Souza Lima' */
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name?: string;

  /** @example 'ana.lima@email.com' */
  @ValidateIf((_, value) => value !== undefined)
  @IsEmail()
  @MaxLength(180)
  email?: string;
}
