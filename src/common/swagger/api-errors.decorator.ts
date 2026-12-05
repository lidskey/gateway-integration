import { applyDecorators } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';

const ERROR_NAMES: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  429: 'Too Many Requests',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
};

/** Texto padrão de cada erro, usado quando a rota não informa um próprio. */
const DEFAULT_MESSAGES: Record<number, string> = {
  400: 'Dados inválidos',
  401: 'Token de acesso ausente, inválido ou expirado',
};

type ErrorDocs = Partial<Record<keyof typeof ERROR_NAMES, string | true>>;

/** Corpo de erro no formato que a API devolve: { statusCode, message, error }. */
export function errorExample(status: number, message: string | string[]) {
  return { statusCode: status, message, error: ERROR_NAMES[status] };
}

/**
 * Documenta no Swagger os erros que a rota pode devolver, cada um com
 * descrição e exemplo de corpo. Use `true` para o texto padrão do código;
 * no 400, o texto é um exemplo da mensagem de validação.
 *
 * @example @ApiErrors({ 400: 'id must be a UUID', 401: true, 404: 'Transação não encontrada' })
 */
export const ApiErrors = (errors: ErrorDocs) =>
  applyDecorators(
    ...Object.entries(errors).map(([code, text]) => {
      const status = Number(code);
      const custom = text === true ? undefined : text;
      // No 400, o texto informado é um exemplo de mensagem de validação.
      const description =
        status === 400
          ? 'Dados inválidos'
          : (custom ?? DEFAULT_MESSAGES[status] ?? ERROR_NAMES[status]);
      // Erros de validação dos DTOs (class-validator, mensagens começando
      // pelo nome do campo) vêm como lista; os demais, como texto.
      const validation = status === 400 && /^[a-z]/.test(custom ?? 'campo');
      const message = validation
        ? [custom ?? 'campo inválido']
        : status === 400
          ? custom!
          : description;
      return ApiResponse({
        status,
        description,
        content: {
          'application/json': { example: errorExample(status, message) },
        },
      });
    }),
  );
