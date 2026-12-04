import { BadRequestException } from '@nestjs/common';

/** Posição na listagem ordenada por (createdAt DESC, id DESC). */
export interface TransactionCursor {
  createdAt: Date;
  id: string;
}

export function encodeCursor(cursor: TransactionCursor): string {
  return Buffer.from(
    JSON.stringify([cursor.createdAt.toISOString(), cursor.id]),
  ).toString('base64url');
}

export function decodeCursor(value: string): TransactionCursor {
  try {
    const [createdAt, id] = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    ) as unknown[];
    const date = new Date(createdAt as string);
    if (typeof id !== 'string' || Number.isNaN(date.getTime())) {
      throw new Error('invalid');
    }
    return { createdAt: date, id };
  } catch {
    throw new BadRequestException('cursor inválido');
  }
}
