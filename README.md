<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Autenticação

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

## Gateway de pagamento

Toda compra (`POST /transactions`) gera um pagamento no gateway [juntosefaz](https://www.juntosefaz.com.br/gateway) (ambiente **staging**: operações simuladas, sem dinheiro real).

### Fluxo da compra

1. A transação é gravada como `pending`.
2. O pagamento é criado no gateway (`POST /payments`), com o valor convertido de centavos para reais e `reference` igual ao id da transação.
3. A transação recebe `gatewayPaymentId` e, no Pix, o `pixCode`. Todos os métodos (pix, boleto e cartão) começam `pending`.

Se o gateway falhar (fora do ar, timeout, erro), a API responde **502** com o `transactionId`. A transação fica registrada como `failed`, com o motivo em `failureReason`, e o cliente pode fazer uma nova compra. A criação do pagamento **não é repetida automaticamente**: o gateway não tem chave de idempotência, então repetir o pedido poderia criar um pagamento duplicado.

### Ações do admin

O gateway não envia webhooks nem permite consultar o status real de um pagamento. Por isso, a confirmação é feita por um admin:

| Rota (só ADMIN) | Transição |
|---|---|
| `POST /transactions/:id/approve` | `pending` → `paid` |
| `POST /transactions/:id/decline` | `pending` → `failed` |
| `POST /transactions/:id/cancel` | `pending` → `canceled` |
| `POST /transactions/:id/refund` | `paid` → `refunded` |

Qualquer outra transição responde **409**. O gateway aceita ações em qualquer ordem, então essa regra fica na API. Se o gateway falhar numa ação, a resposta é **502** e nada é alterado.

### Variáveis de ambiente

| Variável | Descrição |
|---|---|
| `GATEWAY_BASE_URL` | URL base da API do gateway. |
| `GATEWAY_TOKEN` | Token de staging, obtido na conta do gateway. |
| `GATEWAY_TIMEOUT_MS` | Tempo máximo de espera por resposta (padrão `10000`). |

Os testes não chamam o gateway real: os e2e usam um gateway falso (`test/fake-gateway.ts`).

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

This project is already instrumented. To connect it, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It writes the app key and secret into `.env` and makes every `nest start` script (`start`, `start:dev`, `start:debug`) load it. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand: create an application and an API key at [observe.nestjs.com](https://observe.nestjs.com), and set the pair as `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment the app runs in.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
