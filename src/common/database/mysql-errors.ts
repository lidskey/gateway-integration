import { QueryFailedError } from 'typeorm';

function driverCode(error: unknown): string | undefined {
  if (!(error instanceof QueryFailedError)) return undefined;
  return (error.driverError as { code?: string } | undefined)?.code;
}

/** Violação de índice único (ex.: e-mail já cadastrado). */
export function isUniqueViolation(error: unknown): boolean {
  return driverCode(error) === 'ER_DUP_ENTRY';
}

/** Tentativa de apagar uma linha referenciada por chave estrangeira. */
export function isReferencedRowViolation(error: unknown): boolean {
  return driverCode(error) === 'ER_ROW_IS_REFERENCED_2';
}

/** Chave estrangeira apontando para uma linha inexistente. */
export function isMissingReferenceViolation(error: unknown): boolean {
  return driverCode(error) === 'ER_NO_REFERENCED_ROW_2';
}
