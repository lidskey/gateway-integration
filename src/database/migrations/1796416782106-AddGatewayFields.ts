import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGatewayFields1796416782106 implements MigrationInterface {
  name = 'AddGatewayFields1796416782106';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`transactions\` ADD \`gateway_payment_id\` varchar(64) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`transactions\` ADD UNIQUE INDEX \`IDX_ed983b2a9b3d4d7c67bdf94e1e\` (\`gateway_payment_id\`)`,
    );
    await queryRunner.query(
      `ALTER TABLE \`transactions\` ADD \`pix_code\` varchar(255) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`transactions\` ADD \`failure_reason\` varchar(255) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`transactions\` DROP COLUMN \`failure_reason\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`transactions\` DROP COLUMN \`pix_code\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`transactions\` DROP INDEX \`IDX_ed983b2a9b3d4d7c67bdf94e1e\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`transactions\` DROP COLUMN \`gateway_payment_id\``,
    );
  }
}
