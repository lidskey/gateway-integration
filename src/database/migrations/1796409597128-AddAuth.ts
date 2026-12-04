import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAuth1796409597128 implements MigrationInterface {
  name = 'AddAuth1796409597128';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`password_hash\` char(60) NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE \`users\` ADD \`role\` enum ('CUSTOMER', 'ADMIN') NOT NULL DEFAULT 'CUSTOMER'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE \`users\` DROP COLUMN \`role\``);
    await queryRunner.query(
      `ALTER TABLE \`users\` DROP COLUMN \`password_hash\``,
    );
  }
}
