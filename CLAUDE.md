@AGENTS.md

## Regras de acesso
- Rotas exigem token por padrão; públicas usam @Public(); de admin usam @Roles('ADMIN').
- CUSTOMER só acessa os próprios dados: dono vem do token (@CurrentUser); recurso de outra pessoa → 404.
- Nunca retornar password_hash. Valores monetários em centavos.