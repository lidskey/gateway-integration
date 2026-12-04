import { UserResponseDto } from '../../users/dto/user-response.dto.js';
import { AccessTokenResponseDto } from './access-token-response.dto.js';

/** O cadastro já devolve o token: o cliente novo compra sem chamar o login. */
export class RegisterResponseDto extends AccessTokenResponseDto {
  user: UserResponseDto;
}
