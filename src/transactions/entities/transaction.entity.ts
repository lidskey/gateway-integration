import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Course } from '../../courses/entities/course.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { PaymentMethod } from '../enums/payment-method.enum.js';
import { TransactionStatus } from '../enums/transaction-status.enum.js';

@Entity('transactions')
@Index(['createdAt', 'id'])
@Index(['userId', 'createdAt'])
@Index(['courseId', 'createdAt'])
// A mesma chave de idempotência só vale uma vez por comprador.
@Index(['userId', 'idempotencyKey'], { unique: true })
export class Transaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: number;

  // RESTRICT: registros financeiros não são apagados em cascata.
  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user?: User;

  @Column({ name: 'course_id' })
  courseId: number;

  @ManyToOne(() => Course, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'course_id' })
  course?: Course;

  /** Valor cobrado em centavos, copiado do preço do curso no momento da compra. */
  @Column({ name: 'amount_cents', type: 'int', unsigned: true })
  amountCents: number;

  @Column({ type: 'char', length: 3 })
  currency: string;

  @Column({
    type: 'enum',
    enum: TransactionStatus,
    default: TransactionStatus.PENDING,
  })
  status: TransactionStatus;

  @Column({ name: 'payment_method', type: 'enum', enum: PaymentMethod })
  paymentMethod: PaymentMethod;

  @Column({ type: 'tinyint', unsigned: true, default: 1 })
  installments: number;

  /** Id do pagamento no gateway; null se a chamada ao gateway falhou. */
  @Column({
    name: 'gateway_payment_id',
    type: 'varchar',
    length: 64,
    nullable: true,
    unique: true,
  })
  gatewayPaymentId: string | null;

  /** Header Idempotency-Key da compra: repetir o pedido devolve esta transação. */
  @Column({
    name: 'idempotency_key',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  idempotencyKey: string | null;

  /** Código Pix devolvido pelo gateway (só para pagamentos Pix). */
  @Column({ name: 'pix_code', type: 'varchar', length: 255, nullable: true })
  pixCode: string | null;

  /** Por que a transação falhou (ex.: gateway fora do ar). */
  @Column({
    name: 'failure_reason',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  failureReason: string | null;

  // Precisão de milissegundos: é o que o Date do JavaScript preserva,
  // e a paginação por cursor compara esse valor.
  @CreateDateColumn({
    name: 'created_at',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
  })
  createdAt: Date;

  @UpdateDateColumn({
    name: 'updated_at',
    precision: 3,
    default: () => 'CURRENT_TIMESTAMP(3)',
    onUpdate: 'CURRENT_TIMESTAMP(3)',
  })
  updatedAt: Date;
}
