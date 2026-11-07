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


## Referências no codigo

- `backend/src/main/java/api/financas/controllers/AuthController.java`
- `backend/src/main/java/api/financas/services/RegistrationUseCase.java`
- `backend/src/main/java/api/financas/config/SecurityConfiguration.java`
- `backend/src/main/java/api/financas/services/auth/JwtTokenProvider.java`
- `backend/src/main/java/api/financas/config/JWTRequestFilter.java`
- `backend/src/main/java/api/financas/services/auth/RefreshTokenService.java`
