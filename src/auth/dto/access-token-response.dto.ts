export class AccessTokenResponseDto {
  /** @example 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIyIiwicm9sZSI6IkNVU1RPTUVSIn0.assinatura' */
  accessToken: string;
  /** @example 'Bearer' */
  tokenType: 'Bearer';
}
