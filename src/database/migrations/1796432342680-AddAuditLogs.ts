import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAuditLogs1796432342680 implements MigrationInterface {
  name = 'AddAuditLogs1796432342680';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE \`audit_logs\` (\`id\` bigint NOT NULL AUTO_INCREMENT, \`actor_id\` int NULL, \`actor_role\` varchar(20) NULL, \`action\` varchar(40) NOT NULL, \`resource_type\` varchar(30) NULL, \`resource_id\` varchar(64) NULL, \`ip\` varchar(45) NULL, \`metadata\` json NULL, \`created_at\` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), INDEX \`IDX_99fca4a3a4a93c26a756c5aca5\` (\`action\`, \`created_at\`), INDEX \`IDX_4a85d553dbb4006bd350ab6f88\` (\`actor_id\`, \`created_at\`), PRIMARY KEY (\`id\`)) ENGINE=InnoDB`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX \`IDX_4a85d553dbb4006bd350ab6f88\` ON \`audit_logs\``,
    );
    await queryRunner.query(
      `DROP INDEX \`IDX_99fca4a3a4a93c26a756c5aca5\` ON \`audit_logs\``,
    );
    await queryRunner.query(`DROP TABLE \`audit_logs\``);
  }
}
