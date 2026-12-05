# gateway-integration

API REST de uma **loja de cursos digitais**: clientes se cadastram, compram cursos e acompanham as próprias compras; cada compra gera um pagamento no gateway de pagamento **Juntos Se Faz** (ambiente de testes). A confirmação do pagamento chega automaticamente por um **webhook** assinado; um administrador gerencia o catálogo e pode cancelar ou estornar pagamentos.

Projeto desenvolvido para o desafio técnico de Desenvolvedor Back-end Júnior da Juntos Se Faz.

## Sumário

- [Tecnologias](#tecnologias)
- [Arquitetura](#arquitetura)
- [Como rodar localmente](#como-rodar-localmente)
- [Testando a API (Swagger)](#testando-a-api-swagger)
- [Endpoints](#endpoints)
- [Autenticação e perfis](#autenticação-e-perfis)
- [Gateway de pagamento](#gateway-de-pagamento)
- [Testes automatizados](#testes-automatizados)
- [Decisões técnicas](#decisões-técnicas)
- [Uso de IA](#uso-de-ia)

## Tecnologias

| Camada | Escolha |
|---|---|
| Linguagem e framework | TypeScript, Node.js 22, NestJS 12 (ESM) |
| Banco de dados | MySQL 8.4, TypeORM com migrations |
| Infraestrutura | Docker e Docker Compose (MySQL e, opcionalmente, a própria API) |
| Autenticação | JWT (`@nestjs/jwt`), senhas com bcrypt (`bcryptjs`) |
| Validação | `class-validator` com `ValidationPipe` global (rejeita campos desconhecidos) |
| Documentação | Swagger/OpenAPI (`@nestjs/swagger`) em `/docs` |
| Testes | Vitest e Supertest (unitários e e2e) |
| Integração de pagamento | API de staging da [Juntos Se Faz](https://www.juntosefaz.com.br/gateway), com `fetch` nativo |

## Arquitetura

Organização em módulos do NestJS, cada um com controller (HTTP), service (regras de negócio) e repository (acesso ao banco):

```
src/
├── auth/           cadastro, login, guards globais (JWT e perfil), decorators @Public, @Roles e @CurrentUser
├── users/          usuários (entidade, perfis) — gestão só para ADMIN
├── courses/        catálogo de cursos (produtos digitais)
├── transactions/   compras, regras de status do pagamento e ações do admin
├── gateway/        cliente HTTP do gateway de pagamento (único ponto que fala com a API externa)
├── health/         verificação de saúde da API e do banco
├── common/         utilitários compartilhados (erros do MySQL, documentação de erros no Swagger)
├── config/         configuração do banco
└── database/       data source, migrations e seed do admin
```

**Modelo de dados:**

- `users`: `id`, `name`, `email` (único), `password_hash` (bcrypt), `role` (`CUSTOMER` ou `ADMIN`).
- `courses`: `id`, `title`, `description`, `price_cents`, `currency`, `active`.
- `transactions`: `id` (UUID), `user_id`, `course_id`, `amount_cents` (preço copiado do curso no momento da compra), `currency`, `status` (`pending`, `paid`, `failed`, `canceled`, `refunded`), `payment_method` (`pix`, `boleto`, `credit_card`), `installments`, `gateway_payment_id` (único), `pix_code`, `failure_reason`. Chaves estrangeiras com `RESTRICT`: registros financeiros não são apagados em cascata.

Valores monetários são guardados sempre em **centavos** (inteiro); a conversão para reais acontece só no cliente do gateway.

## Como rodar localmente

**Pré-requisitos:** Node.js 22+, Docker e Docker Compose.

```bash
# 1. Dependências
npm install

# 2. Variáveis de ambiente: copie o exemplo e preencha os valores
cp .env.example .env
```

No `.env`, preencha:

| Variável | O que colocar |
|---|---|
| `DB_*` | Já vêm prontos para o MySQL do Docker Compose. |
| `JWT_SECRET` | Um segredo de 32+ caracteres: `openssl rand -base64 48` |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | E-mail e senha (12 a 72 caracteres) do primeiro administrador. |
| `GATEWAY_TOKEN` | Token de staging, obtido na conta da [Juntos Se Faz](https://www.juntosefaz.com.br/gateway). |

```bash
# 3. Banco de dados (MySQL em Docker)
docker compose up -d

# 4. Tabelas e primeiro administrador
npm run migration:run
npm run seed:admin

# 5. API em modo de desenvolvimento
npm run start:dev
```

A API sobe em `http://localhost:3000`. Para conferir: `curl http://localhost:3000/health` deve responder `{"status":"ok","database":"up"}`.

O catálogo começa vazio: crie um curso como admin (`POST /courses`) antes de testar uma compra.

### Alternativa: tudo em Docker

Com o `.env` preenchido (passo 2), a API também roda em container, junto com o MySQL:

```bash
docker compose --profile app up -d --build             # sobe MySQL e API; as migrations rodam na subida
docker compose exec api node dist/database/seed-admin.js  # cria o primeiro admin
```

A API fica em `http://localhost:3000` (para usar outra porta: `API_PORT=8080 docker compose --profile app up -d --build`). Sem o `--profile app`, o Compose sobe só o MySQL, como no passo 3.

## Testando a API (Swagger)

A documentação interativa fica em **http://localhost:3000/docs**. Cada rota mostra o perfil exigido no título (ex.: `[ADMIN] Estornar pagamento`), os campos com exemplos e todos os códigos de resposta, com exemplo do corpo.

Roteiro rápido de uma compra completa:

1. `POST /auth/login` com o `ADMIN_EMAIL` e o `ADMIN_PASSWORD` do `.env`. Copie o `accessToken`.
2. Clique em **Authorize** e cole o token. Crie um curso em `POST /courses`.
3. `POST /auth/register` para criar um cliente. A resposta já traz um `accessToken`. Faça **Authorize → Logout** e autorize com o token do cliente.
4. `POST /transactions` com `{ "courseId": 1, "paymentMethod": "pix" }`. A resposta traz o `id` da transação, o `gatewayPaymentId` e o `pixCode` gerados pelo gateway.
5. Espere uns 5 segundos e consulte `GET /transactions/{id}`. O status passa a `paid` sozinho: o simulador aprovou o pagamento no gateway e avisou a API pelo webhook (veja [Confirmação automática por webhook](#confirmação-automática-por-webhook)).

Também há uma coleção do **Insomnia** com 41 requisições em `docs_tests/insomnia.json` (importe e preencha `admin_email` e `admin_password` no environment).

## Endpoints

| Método e rota | Perfil | Descrição |
|---|---|---|
| `POST /auth/register` | Público | Cadastra um cliente e devolve o token |
| `POST /auth/login` | Público | Login, devolve o token |
| `GET /health` | Público | Saúde da API e do banco |
| `GET /courses`, `GET /courses/:id` | Público | Catálogo |
| `POST /courses`, `PATCH /courses/:id` | ADMIN | Cria e edita cursos |
| `GET /users`, `GET/PATCH/DELETE /users/:id` | ADMIN | Gestão de usuários |
| `POST /transactions` | CUSTOMER | Compra um curso (cria o pagamento no gateway); aceita o header `Idempotency-Key` |
| `GET /transactions` | CUSTOMER, ADMIN | Lista com filtros (`status`, `paymentMethod`, `courseId`, `userId`) e paginação por cursor |
| `GET /transactions/:id` | CUSTOMER, ADMIN | Detalhe de uma transação |
| `POST /transactions/:id/cancel` | ADMIN | `pending` → `canceled` |
| `POST /transactions/:id/refund` | ADMIN | `paid` → `refunded` |
| `GET /audit-logs` | ADMIN | Registros de auditoria, com filtros (`action`, `actorId`) e paginação (`beforeId`) |
| `POST /webhooks/gateway` | Público, com assinatura HMAC | Aviso do gateway: `approved` → `paid`, `declined` → `failed` |

## Auditoria

A tabela `audit_logs` registra quem fez o quê, quando e de qual IP. Ela só recebe inserções: nenhum código altera ou apaga um registro.

| Evento | Quando |
|---|---|
| `USER_REGISTERED` | Cadastro de cliente |
| `LOGIN_SUCCESS` / `LOGIN_FAILED` | Login com sucesso ou com falha (sem gravar o e-mail digitado) |
| `TRANSACTION_CANCELED` / `TRANSACTION_REFUNDED` | Admin cancelou ou estornou (com o admin, o IP e a transição) |
| `WEBHOOK_APPLIED` | Webhook do gateway mudou o status de uma transação |
| `WEBHOOK_REJECTED` | Webhook com assinatura ausente ou inválida (com o IP) |

O admin consulta em `GET /audit-logs`. Senha, token, e-mail digitado no login e corpo das requisições nunca são gravados. Uma falha ao gravar a auditoria aparece no log da aplicação, mas não derruba a operação principal.

## Autenticação e perfis

A API usa JWT (Bearer). Toda rota exige token, exceto `POST /auth/register`, `POST /auth/login`, `GET /health` e o catálogo (`GET /courses`, `GET /courses/:id`). A documentação interativa fica em `/docs` (Swagger): use o botão **Authorize** com o `accessToken` do login.

### Perfis

| Perfil | O que pode fazer |
|---|---|
| `CUSTOMER` | Comprar (`POST /transactions`) e ver **só as próprias** transações. |
| `ADMIN` | Ver todos os usuários e todas as transações (pode filtrar por `userId`), e gerenciar cursos. |

- `POST /auth/register` sempre cria um `CUSTOMER` (um `role` enviado no body é ignorado) e já devolve `{ "user", "accessToken", "tokenType" }`, então o cliente novo pode comprar sem chamar o login.
- `POST /auth/login` devolve `{ "accessToken", "tokenType": "Bearer" }`. O token expira em `JWT_EXPIRES_IN` (padrão `1h`) e só carrega `sub` (id) e `role`.
- Senhas são guardadas com bcrypt (custo 12) e nunca aparecem em nenhuma resposta.
- O perfil é lido do banco a cada requisição: se mudar, vale na hora, sem esperar o token expirar.
- **Limite de tentativas:** `POST /auth/login` e `POST /auth/register` aceitam até `AUTH_RATE_LIMIT` requisições por minuto por IP (padrão 10). Acima disso, a resposta é **429**. Isso dificulta ataques de força bruta contra senhas.

### O cliente só acessa os próprios dados

O dono de uma transação vem **sempre do token**, nunca do body, da query ou da URL. Para um `CUSTOMER`, as consultas já filtram pelo dono, então uma transação de outra pessoa responde **404**, igual a uma inexistente (sem revelar que ela existe). Rota de admin acessada por `CUSTOMER` responde **403**; sem token ou com token inválido, **401**.

### Criando o primeiro ADMIN

Nenhum endpoint cria admin. Defina `ADMIN_EMAIL` e `ADMIN_PASSWORD` (12 a 72 caracteres) no `.env` e rode:

```bash
npm run migration:run
npm run seed:admin
```

O seed não altera nada se o e-mail já existir.

### Variáveis de ambiente

| Variável | Descrição |
|---|---|
| `JWT_SECRET` | Segredo do HS256, com pelo menos 32 caracteres (`openssl rand -base64 48`). |
| `JWT_EXPIRES_IN` | Validade do token, ex.: `1h`. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Usados só pelo `npm run seed:admin`. |
| `AUTH_RATE_LIMIT` | Tentativas de login/cadastro por IP por minuto (padrão `10`). |

## Gateway de pagamento

Toda compra (`POST /transactions`) gera um pagamento no gateway [juntosefaz](https://www.juntosefaz.com.br/gateway) (ambiente **staging**: operações simuladas, sem dinheiro real).

### Fluxo da compra

1. A transação é gravada como `pending`.
2. O pagamento é criado no gateway (`POST /payments`), com o valor convertido de centavos para reais e `reference` igual ao id da transação.
3. A transação recebe `gatewayPaymentId` e, no Pix, o `pixCode`. Todos os métodos (pix, boleto e cartão) começam `pending`.

Se o gateway falhar (fora do ar, timeout, erro), a API responde **502** com o `transactionId`. A transação fica registrada como `failed`, com o motivo em `failureReason`, e o cliente pode fazer uma nova compra. A criação do pagamento **não é repetida automaticamente**: o gateway não tem chave de idempotência, então repetir o pedido poderia criar um pagamento duplicado.

### Idempotência da compra

Se o cliente não recebe a resposta (rede caiu, timeout) e tenta de novo, não pode ser cobrado duas vezes. Por isso `POST /transactions` aceita o header **`Idempotency-Key`** (até 64 caracteres, por exemplo um UUID gerado pelo cliente):

- **Primeira vez:** cria a compra normalmente (201) e grava a chave na transação.
- **Mesma chave e mesma compra:** devolve a transação original com **200** e o header `Idempotent-Replayed: true`, sem chamar o gateway.
- **Mesma chave em outra compra** (outro curso, método ou parcelas): **422**.
- **Original ainda esperando o gateway:** **409**; basta tentar de novo em instantes.

A chave é única por cliente (índice único em `user_id` + `idempotency_key`). Se dois pedidos com a mesma chave chegam juntos, o banco deixa só um gravar, antes de qualquer chamada ao gateway, e o outro recebe a compra original. Uma compra que falhou no gateway é devolvida como está (`failed`); para tentar de novo, o cliente usa uma chave nova.

### Confirmação automática por webhook

Num gateway de produção, quando o cliente paga o Pix o gateway avisa a loja por um webhook. A API tem esse endpoint:

`POST /webhooks/gateway`, com o corpo `{ "paymentId": "payments_...", "status": "approved" | "declined" }` e o header `x-gateway-signature: sha256=<hex>`.

- **Assinatura:** o header é o HMAC-SHA256 do corpo cru com o segredo `WEBHOOK_SECRET`, comparado em tempo constante. Sem assinatura válida, ou sem segredo configurado, a resposta é **401** e nada muda. A rota é pública (o gateway não tem token JWT), e a assinatura é o que a protege.
- **Transições:** `approved` leva `pending` → `paid`, e `declined` leva `pending` → `failed`.
- **Idempotência:** um aviso repetido responde **200** com `changed: false` e não altera nada, porque gateways reenviam webhooks. Um aviso que contradiz o status atual (ex.: `approved` numa transação cancelada) responde **409**.

**Simulador de pagamento.** O gateway de staging não envia webhooks e não alcançaria uma API em `localhost`. Por isso, com `PAYMENT_AUTO_CONFIRM=true`, a própria API faz o papel do cliente pagando e do gateway avisando: alguns segundos depois da compra (`PAYMENT_AUTO_CONFIRM_DELAY_MS`, padrão 5000), ela aprova o pagamento no gateway real (`POST /payments/:id/approve`) e envia a si mesma o webhook assinado, pelo mesmo endpoint que um gateway de produção usaria. Para usar um gateway real, basta desligar o simulador e cadastrar a URL do webhook nele.

### Ações do admin

| Rota (só ADMIN) | Transição |
|---|---|
| `POST /transactions/:id/cancel` | `pending` → `canceled` |
| `POST /transactions/:id/refund` | `paid` → `refunded` |

Aprovar e recusar não são ações do admin: chegam pelo webhook. Qualquer outra transição responde **409**. O gateway aceita ações em qualquer ordem, então essa regra fica na API. Se o gateway falhar numa ação, a resposta é **502** e nada é alterado.

### Variáveis de ambiente

| Variável | Descrição |
|---|---|
| `GATEWAY_BASE_URL` | URL base da API do gateway. |
| `GATEWAY_TOKEN` | Token de staging, obtido na conta do gateway. |
| `GATEWAY_TIMEOUT_MS` | Tempo máximo de espera por resposta (padrão `10000`). |
| `WEBHOOK_SECRET` | Segredo da assinatura do webhook (gere com `openssl rand -hex 32`). Sem ele, o webhook recusa tudo. |
| `PAYMENT_AUTO_CONFIRM` | `true` liga o simulador que confirma os pagamentos automaticamente. |
| `PAYMENT_AUTO_CONFIRM_DELAY_MS` | Espera antes da confirmação automática (padrão `5000`). |
| `WEBHOOK_URL` | Para onde o simulador envia o webhook (padrão `http://localhost:$PORT/webhooks/gateway`). |

Os testes não chamam o gateway real: os e2e usam um gateway falso (`test/fake-gateway.ts`).

## Testes automatizados

```bash
npm test            # unitários
npm run test:e2e    # ponta a ponta (precisa do MySQL rodando e das migrations aplicadas)
npm run test:cov    # cobertura
```

- **Unitários:** regras de transação e de status, idempotência da compra, auditoria, webhook (transições e idempotência), assinatura HMAC, simulador de pagamento, cliente do gateway (conversão de valores, erros, timeout, logs sem token), guard de perfis e a documentação do Swagger (o perfil no título de cada rota é conferido contra o `@Roles`/`@Public` real).
- **E2E:** a aplicação inteira contra o MySQL, com o gateway substituído por um falso (`test/fake-gateway.ts`), sem chamadas à internet. Cobrem cadastro (o `role` do body é ignorado), 401 sem token, 403 para cliente em rota de admin, **404 quando um cliente tenta ver a transação de outro**, listagem filtrada pelo dono, `Idempotency-Key` (repetição devolve a mesma compra, chave reusada em outra compra é 422), auditoria (eventos gravados e 403 para cliente), webhook (aprovação, recusa, aviso repetido, assinatura inválida com 401), cancelamento, estorno, transições inválidas (409) e gateway fora do ar (502 com a transação registrada como `failed`).
- A integração com o gateway real foi validada manualmente pelo Swagger, pelo Insomnia e por um roteiro que chamou todas as rotas em sucesso e erro.

## Decisões técnicas

- **Confirmação por webhook, com simulador em staging.** O gateway de staging não envia webhooks nem tem consulta de status real (`GET /payments/:id` só ecoa o id). Todos os pagamentos começam `pending`, e a confirmação chega por `POST /webhooks/gateway`, assinado com HMAC e idempotente. Em staging, um simulador interno aprova no gateway e envia esse webhook. Assim o fluxo é automático e o código de produção é o mesmo. A confirmação é agendada em memória: se a API reiniciar antes, a transação fica `pending` e o admin pode cancelá-la. Com mais tempo, isso iria para uma fila (BullMQ), e o webhook ganharia um timestamp assinado contra reenvio malicioso.
- **Regras de transição na API.** O gateway aceita qualquer ação em qualquer ordem; a API só permite as transições válidas (409 nas demais) e grava a mudança com uma atualização condicional ao status atual, para que duas ações simultâneas não se sobrescrevam.
- **Falha do gateway não perde a compra.** A transação é gravada antes da chamada externa (fora de transação do banco). Se o gateway falhar, ela fica `failed` com o motivo, e a API responde 502 com o `transactionId`.
- **Sem novas tentativas automáticas.** O gateway não tem chave de idempotência; repetir um `POST /payments` poderia gerar cobrança duplicada.
- **Idempotência na borda da API.** Como o gateway não oferece chave de idempotência, ela fica na API: o header `Idempotency-Key` com índice único no banco garante que um reenvio do cliente nunca crie um segundo pagamento.
- **Dono sempre do token.** O comprador nunca vem do body ou da URL. Recurso de outra pessoa responde 404 (e não 403), para não revelar que ele existe.
- **Logs da integração.** Cada chamada ao gateway registra rota, status HTTP, id do pagamento e duração; falhas saem como `WARN`. O token nunca é registrado. Com `LOG_FORMAT=json` no `.env`, cada log vira uma linha JSON (`level`, `timestamp`, `context`, `message` e `traceId`, que liga todas as linhas da mesma requisição), pronta para ferramentas de log. Sem a variável, os logs saem em texto colorido, mais legível no desenvolvimento.

## Uso de IA

Usei IA durante todo o desenvolvimento, apenas ferramentas da Anthropic, em três frentes:

| Ferramenta | Quando | Uso |
|---|---|---|
| **Claude** (chat, claude.ai) | Planejamento, antes e durante o código | Análise do enunciado, escolha do domínio, modelagem inicial das tabelas, ajuda com a conexão do MySQL em Docker no DBeaver, leitura da documentação do gateway, pesquisa sobre controle de acesso segundo LGPD e PCI DSS, e escrita do prompt de autenticação (`src/docs/specs/auth-rbac.md`) e das regras do `CLAUDE.md`. |
| **Claude Code** (terminal), 03/12 | Base do projeto | Criação do projeto NestJS com TypeORM e MySQL (Docker Compose), organização em módulos (`users`, `courses`, `transactions`, `health`), migration inicial, listagem de transações com paginação e primeiros testes. |
| **Claude Code** (terminal), 04/12 | Funcionalidades, testes e documentação | Autenticação e perfis, integração com o gateway, confirmação automática por webhook, Swagger, testes, README, coleção do Insomnia e bônus (limite de tentativas, logs em JSON e Docker). |

**O que foi feito com ajuda de IA e por quê:**

- **Planejamento:** pedi ao Claude que analisasse o desafio e sugerisse o domínio e as tabelas. Ele recomendou uma loja de produtos digitais, para concentrar o esforço no pagamento; escolhi uma **loja de cursos**.
- **Autenticação e perfis:** pesquisei com o Claude o que a LGPD e o PCI DSS pedem sobre acesso a dados de clientes. A primeira proposta tinha quatro perfis, refresh token, auditoria e endpoints de LGPD. Pedi duas simplificações até chegar à versão atual: só `CUSTOMER` e `ADMIN`, JWT de 1 hora, admin criado por seed e a regra de que o cliente só vê os próprios dados.
- **Integração com o gateway:** o Claude leu a documentação do gateway e mostrou que ele é simulado e não guarda estado. Por isso o banco da API é a fonte da verdade. O Claude Code testou a API de staging antes de propor o fluxo.
- **Confirmação do pagamento:** a primeira versão dependia de um admin aprovar cada compra. Pedi uma alternativa automática; como o gateway de staging não envia webhooks, a IA propôs um endpoint de webhook assinado com HMAC e um simulador que faz o papel do gateway. Escolhi essa opção e decidi remover as rotas de aprovar e recusar do admin.
- **Idempotência e auditoria:** tinham ficado fora da versão simplificada da autenticação. Revendo as sugestões iniciais do Claude, decidi incluir as duas no fim: a chave de idempotência protege contra cobrança duplicada, e a auditoria registra as ações sensíveis. O refresh token ficou de fora por ter menos impacto no escopo.
- **Código, testes e documentação:** escritos pelo Claude Code a partir dos planos que eu aprovei.

O motivo foi acelerar a entrega dentro do prazo, mantendo as decisões comigo. Parte do que a IA sugeriu ficou de fora por escolha minha, para manter o escopo do desafio: tabela `customers` separada, pedidos com vários itens, estorno parcial e refresh token (o JWT de 1 hora atende ao escopo; seria o próximo passo, com rotação e revogação no logout).

**Como revisei, validei e testei:**

- **Plano antes do código:** em cada etapa a IA apresentou um plano com as alternativas, e eu aprovei ou escolhi a opção antes da implementação. Exemplos: manter os dados do cliente na tabela `users` em vez de criar `customers`; todos os pagamentos começarem `pending`; transação `failed` com 502 quando o gateway falha.
- **Testes automatizados** rodando a cada mudança (build, lint e testes unitários e e2e).
- **Testes manuais** pelo Swagger e pelo Insomnia, como cliente e como admin, incluindo o isolamento entre clientes.
- **Validação contra o gateway real** de staging: compra, aprovação, confirmação automática por webhook, cancelamento e estorno, além de um roteiro que chamou todas as rotas e conferiu os status esperados.
- **Revisão de segurança** antes de publicar o repositório: conferência de que `.env`, tokens e senhas não estão versionados.

## API hospedada

Não há versão hospedada; a API roda localmente conforme [Como rodar localmente](#como-rodar-localmente).
