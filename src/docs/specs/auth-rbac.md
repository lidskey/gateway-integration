# Tarefa: autenticação simples com perfis CUSTOMER e ADMIN

## Contexto
API REST em **NestJS + TypeScript + MySQL** para um desafio técnico (loja de produtos digitais com transações de pagamento). É um projeto fictício: quero a solução **mais simples possível** que funcione corretamente. **Não implemente a integração com o gateway de pagamento agora.**

## Antes de codar
Analise o projeto (ORM, migrations, entidades existentes, estrutura de módulos) e **siga os padrões existentes**. Apresente um plano curto e espere minha aprovação.

## O que implementar
1. **Tabela `users`:** `id`, `email` (único), `password_hash`, `role` ENUM(`CUSTOMER`,`ADMIN`) default `CUSTOMER`, `created_at`. Adicione `user_id` (FK, único) em `customers` para ligar o cliente ao usuário. Crie isso via migration.
2. **`POST /auth/register`** (público): cria o usuário com perfil **CUSTOMER** e o `customer` ligado a ele. Ignora qualquer `role` enviado no body. Senha com **bcrypt**.
3. **`POST /auth/login`** (público): retorna um **JWT** (expira em 1h) com `sub` e `role` no payload. Mensagem de erro genérica: "e-mail ou senha inválidos".
4. **Guards globais:** `JwtAuthGuard` (toda rota exige token, exceto as marcadas com `@Public()`) e `RolesGuard` com o decorator `@Roles('ADMIN')`. Decorator `@CurrentUser()` para pegar o usuário logado.
5. **Regra de acesso:**
   - **CUSTOMER** só vê e cria os próprios pedidos e transações. O dono vem **sempre do token**, nunca do body ou da URL. Se o recurso for de outra pessoa, responda **404**.
   - **ADMIN** vê todos os clientes, pedidos e transações.
6. **ADMIN criado por seed** com `ADMIN_EMAIL` e `ADMIN_PASSWORD` da `.env`. Nenhum endpoint cria admin.
7. **Respostas:** nunca retornar `password_hash`.
8. **`.env.example`** atualizado com `JWT_SECRET`, `JWT_EXPIRES_IN`, `ADMIN_EMAIL` e `ADMIN_PASSWORD`, sem valores reais.
9. **Swagger:** `@ApiBearerAuth` nas rotas protegidas.

## Testes e2e
- Registro com `role: "ADMIN"` no body cria CUSTOMER.
- Rota protegida sem token retorna 401.
- Cliente A tentando ver transação do cliente B recebe 404.
- CUSTOMER acessando rota de admin recebe 403.
- ADMIN lista transações de todos os clientes.

## README
Uma seção curta "Autenticação" explicando os dois perfis, como criar o admin pelo seed e a regra de que o cliente só acessa os próprios dados.

## Ao final
Build e testes passando. Me mostre um resumo dos arquivos alterados e como rodar o seed.