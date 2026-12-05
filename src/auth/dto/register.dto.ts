import { ApiHideProperty } from '@nestjs/swagger';
import {
  Allow,
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  /** @example 'Ana Souza' */
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name: string;

  /** @example 'ana@email.com' */
  @IsEmail()
  @MaxLength(180)
  email: string;

  /**
   * bcrypt só considera os primeiros 72 bytes.
   * @example 'senha12345'
   */
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  /**
   * Aceito só para ser ignorado: o cadastro sempre cria CUSTOMER. Sem o
   * @Allow(), o ValidationPipe (forbidNonWhitelisted) responderia 400.
   */
  @ApiHideProperty()
  @Allow()
  role?: unknown;
}
