/** Custo do bcrypt: 2^12 rodadas (~250 ms por hash). */
export const BCRYPT_ROUNDS = 12;

/** Payload do access token: só o id e o perfil, nada de dado pessoal. */
export interface JwtPayload {
  sub: string;
  role: string;
}
