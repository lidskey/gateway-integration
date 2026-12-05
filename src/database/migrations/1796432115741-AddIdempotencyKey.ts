import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddIdempotencyKey1796432115741 implements MigrationInterface {
  name = 'AddIdempotencyKey1796432115741';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`transactions\` ADD \`idempotency_key\` varchar(64) NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX \`IDX_6c25b7ddc7ff4bfdd409900ab9\` ON \`transactions\` (\`user_id\`, \`idempotency_key\`)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX \`IDX_6c25b7ddc7ff4bfdd409900ab9\` ON \`transactions\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`transactions\` DROP COLUMN \`idempotency_key\``,
    );
  }
}
