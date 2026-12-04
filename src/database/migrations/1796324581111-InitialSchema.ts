import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitialSchema1796324581111 implements MigrationInterface {
  name = 'InitialSchema1796324581111';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`courses\` (\`id\` int NOT NULL AUTO_INCREMENT, \`title\` varchar(200) NOT NULL, \`description\` text NULL, \`price_cents\` int UNSIGNED NOT NULL, \`currency\` char(3) NOT NULL DEFAULT 'BRL', \`active\` tinyint NOT NULL DEFAULT 1, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`users\` (\`id\` int NOT NULL AUTO_INCREMENT, \`name\` varchar(120) NOT NULL, \`email\` varchar(180) NOT NULL, \`created_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6), \`updated_at\` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6), UNIQUE INDEX \`IDX_97672ac88f789774dd47f7c8be\` (\`email\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `CREATE TABLE \`transactions\` (\`id\` varchar(36) NOT NULL, \`user_id\` int NOT NULL, \`course_id\` int NOT NULL, \`amount_cents\` int UNSIGNED NOT NULL, \`currency\` char(3) NOT NULL, \`status\` enum ('pending', 'paid', 'failed', 'refunded', 'canceled') NOT NULL DEFAULT 'pending', \`payment_method\` enum ('credit_card', 'pix', 'boleto') NOT NULL, \`installments\` tinyint UNSIGNED NOT NULL DEFAULT '1', \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), \`updated_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3), INDEX \`IDX_7898c568adb4fd3f618e183d9a\` (\`course_id\`, \`created_at\`), INDEX \`IDX_843ef91438dec68148bec2df9d\` (\`user_id\`, \`created_at\`), INDEX \`IDX_6abe061bc654f276211aa27a79\` (\`created_at\`, \`id\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
    await queryRunner.query(
      `ALTER TABLE \`transactions\` ADD CONSTRAINT \`FK_e9acc6efa76de013e8c1553ed2b\` FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE \`transactions\` ADD CONSTRAINT \`FK_8bb42eefca0394e5dfa28402089\` FOREIGN KEY (\`course_id\`) REFERENCES \`courses\`(\`id\`) ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE \`transactions\` DROP FOREIGN KEY \`FK_8bb42eefca0394e5dfa28402089\``,
    );
    await queryRunner.query(
      `ALTER TABLE \`transactions\` DROP FOREIGN KEY \`FK_e9acc6efa76de013e8c1553ed2b\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_6abe061bc654f276211aa27a79\` ON \`transactions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_843ef91438dec68148bec2df9d\` ON \`transactions\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_7898c568adb4fd3f618e183d9a\` ON \`transactions\``,
    );
    await queryRunner.query(`DROP TABLE \`transactions\``);
    await queryRunner.query(
      `DROP INDEX \`IDX_97672ac88f789774dd47f7c8be\` ON \`users\``,
    );
    await queryRunner.query(`DROP TABLE \`users\``);
    await queryRunner.query(`DROP TABLE \`courses\``);
  }
}
