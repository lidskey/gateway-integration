// Cria o primeiro ADMIN a partir de ADMIN_EMAIL e ADMIN_PASSWORD do .env.
// Rode com `npm run seed:admin` (compila e executa sobre dist/, como as
// migrations). Se o e-mail já existir, não altera nada.
import bcrypt from 'bcryptjs';
import { BCRYPT_ROUNDS } from '../auth/auth.constants.js';
import { User } from '../users/entities/user.entity.js';
import { Role } from '../users/enums/role.enum.js';
import dataSource from './data-source.js';

const email = process.env.ADMIN_EMAIL?.trim();
const password = process.env.ADMIN_PASSWORD;

if (!email || !password) {
  console.error('Defina ADMIN_EMAIL e ADMIN_PASSWORD no .env');
  process.exit(1);
}
if (password.length < 12 || password.length > 72) {
  console.error('ADMIN_PASSWORD precisa ter entre 12 e 72 caracteres');
  process.exit(1);
}

await dataSource.initialize();
try {
  const users = dataSource.getRepository(User);
  const existing = await users.findOneBy({ email });
  if (existing) {
    console.log(
      `Usuário ${email} já existe (perfil ${existing.role}); nada alterado.`,
    );
  } else {
    await users.insert({
      name: 'Administrador',
      email,
      passwordHash: await bcrypt.hash(password, BCRYPT_ROUNDS),
      role: Role.ADMIN,
    });
    console.log(`ADMIN ${email} criado.`);
  }
} finally {
  await dataSource.destroy();
}
