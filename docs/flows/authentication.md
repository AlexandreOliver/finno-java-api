# Fluxo de autenticação

Os endpoints implementados pelo `AuthController` estão sob `/api/v1/auth`.

## Cadastro

`POST /api/v1/auth/register`

1. A API valida nome, email e senha.
2. Converte o email para o objeto de valor `Email`, que remove espaços nas extremidades e normaliza para minusculas.
3. `RegistrationUseCase` verifica se o email já existe e aplica hash na senha antes de salvar o usuário e cria uma conta.
4. A resposta contem identificador; a senha não é retornada.

## Login

`POST /api/v1/auth/login`

1. A API valida email e senha e solicita a autenticação ao `AuthenticationManager`.
2. Se as credenciais forem válidas, `JwtTokenProvider` emite um JWT assinado com HS256 e `RefreshTokenService` cria um refresh token opaco.
3. A resposta retorna `accessToken`, `tokenType` e `expiresIn`. O refresh token é enviado somente no cookie `refresh_token`, com `HttpOnly`, `Secure`, `SameSite=Strict` e `Path=/api/v1/auth`.
4. A validade do access token é configurável por `JWT_EXPIRATION_SECONDS` (padrão: 15 minutos); a do refresh token é configurável por `JWT_REFRESH_EXPIRATION_SECONDS` (padrão: 30 dias).

## Renovação

`POST /api/v1/auth/refresh`

1. O navegador envia automaticamente o cookie `refresh_token` (o cliente deve habilitar o envio de credenciais).
2. A API compara o hash SHA-256 com os registros persistidos.
3. Se válido, revoga o token apresentado, emite um novo refresh token e access token e atualiza o cookie. O `Max-Age` usa o tempo restante até a expiração absoluta da família, sem reiniciar os 30 dias.
4. Um refresh token ausente, revogado ou expirado resulta em `401`; a API limpa o cookie. A reutilização de um token revogado revoga a família da sessão.

## Logout

`POST /api/v1/auth/logout`

O navegador envia o cookie `refresh_token`. A API revoga todos os refresh tokens ativos dessa família e limpa o cookie usando o mesmo `Path` e atributos. Se não houver cookie, a API ainda limpa o cookie e responde sem conteúdo. Access tokens já emitidos continuam válidos até expirarem.

## Acesso autenticado

Para rotas protegidas, o cliente deve enviar o token no cabeçalho `Authorization`, usando o esquema `Bearer`. O filtro JWT valida a assinatura e a expiração e estabelece a identidade da requisição. A aplicação usa sessão stateless.

`GET /api/v1/users/me` devolve `id`, `name` e `email` do dono do token, nunca a senha. Sem token válido, responde `401`. O filtro JWT carrega o usuário do banco a cada requisição, então nome e e-mail estão sempre atualizados. No frontend, `fetchCurrentUser` (`src/features/auth/api/userApi.ts`) chama essa rota. Ela é útil para saber quem está logado depois de restaurar a sessão com o refresh token.

O frontend mantém o access token em memória e chama `POST /api/v1/auth/refresh` com credenciais quando precisa renová-lo. O refresh token permanece somente no cookie `HttpOnly`; não é acessado nem armazenado pelo JavaScript. O desenvolvimento usa o proxy do Vite (`/api` para `http://localhost:8080`), evitando uma origem diferente.

## Locais de dinheiro

- `GET /api/v1/accounts` lista as carteiras de dinheiro físico e contas bancárias do usuário autenticado.
- `POST /api/v1/accounts` cria um local com `label`, `type` (`CASH` ou `BANK`), `institutionName` (opcional, só para `BANK`), `openingBalanceCents` e `openedOn` (data de abertura, [ADR 0014](../decisions/0014-saldo-inicial-e-data-de-abertura.md)).
- O saldo é um inteiro em centavos e pode ser negativo ([ADR 0010](../decisions/0010-valores-em-centavos-na-api.md)). Nome e instituição não se repetem por usuário ([ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md)).
- A API deriva o proprietário do usuário autenticado pelo JWT; o cliente não envia `ownerId`.

## Movimentações e dashboard

- `GET /api/v1/movements` lista, em páginas, as receitas, despesas e transferências do usuário autenticado, com filtros por tipo, conta, categoria e descrição e com os totais do filtro ([ADR 0021](../decisions/0021-saldo-por-conta-e-lista-unificada.md), [lista unificada](../Entities/Ledger.md#lista-unificada)). `GET /api/v1/transactions` foi removida ([ADR 0023](../decisions/0023-remocao-da-listagem-de-transacoes.md)).
- `from` e `to` são parâmetros opcionais no formato `YYYY-MM-DD`; quando usados, incluem o dia inteiro e são comparados com a data local de cada movimentação ([ADR 0011](../decisions/0011-data-hora-local-com-fuso.md)). Intervalo invertido retorna `400`.
- Cada item inclui conta, categoria, tipo, valor em centavos (`amountCents`) e data da movimentação. O proprietário é sempre inferido do JWT.
- Os totais do painel vêm de `GET /api/v1/summary/monthly` e `GET /api/v1/summary/balance-history` ([resumos do painel](dashboard-summary.md)).
- O frontend consulta o mês atual por padrão e permite alterar o período para atualizar a lista e o resumo de receitas/despesas.

Para uma demonstração local, ativar o perfil Spring `demo` cria o login
`demo@finno.local` / `FinnoDemo123!` e dados fictícios. O seed só executa quando
esse perfil é explicitamente ativado; ele não modifica um usuário demo já
existente e não deve ser habilitado em produção. Consulte a seção de dados de
demonstração no [README principal](../../README.md).

## Referências no codigo

- `backend/src/main/java/api/financas/controllers/AuthController.java`
- `backend/src/main/java/api/financas/services/RegistrationUseCase.java`
- `backend/src/main/java/api/financas/config/SecurityConfiguration.java`
- `backend/src/main/java/api/financas/services/auth/JwtTokenProvider.java`
- `backend/src/main/java/api/financas/config/JWTRequestFilter.java`
- `backend/src/main/java/api/financas/services/auth/RefreshTokenService.java`
- `backend/src/main/java/api/financas/controllers/AccountController.java`
- `backend/src/main/java/api/financas/services/AccountService.java`
- `backend/src/main/java/api/financas/controllers/TransactionController.java`
- `backend/src/main/java/api/financas/services/TransactionService.java`
