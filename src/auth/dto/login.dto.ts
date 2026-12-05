import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  /** @example 'ana@email.com' */
  @IsEmail()
  email: string;

  /** @example 'senha12345' */
  @IsString()
  @IsNotEmpty()
  @MaxLength(72)
  password: string;
}
