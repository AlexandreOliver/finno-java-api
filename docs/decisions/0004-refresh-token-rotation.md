# ADR 0004: Rotação de refresh tokens

- Status: Adotada

## Contexto

O access token JWT tem validade limitada. Para permitir que o usuário continue autenticado sem informar suas credenciais repetidamente, é necessário renovar os tokens e também permitir revogação, por exemplo, no logout ou diante de um token comprometido.

Um refresh token mantido apenas em memória não sobrevive a reinicializações da aplicação e não funciona de forma confiável com múltiplas instâncias.

## Decisão

- Usar access tokens JWT de curta duração, configuráveis por `JWT_EXPIRATION_SECONDS` (padrão: 15 minutos).
- Usar refresh tokens opacos, gerados criptograficamente e transportados pelo cookie `refresh_token`, marcado como `HttpOnly`, `Secure` e `SameSite=Strict`.
- Persistir somente o hash SHA-256 do refresh token, associado ao usuário, à expiração, ao estado de revogação e à família da sessão.
- Definir validade absoluta de 30 dias para cada família, configurável por `JWT_REFRESH_EXPIRATION_SECONDS`. A rotação não estende esse prazo.
- Expor `POST /api/v1/auth/refresh`, recebendo o refresh token por cookie `HttpOnly`, `Secure`, `SameSite=Strict` e `Path=/api/v1/auth`. Cada renovação válida revoga o token apresentado e emite novos refresh e access tokens atomicamente.
- Se um refresh token revogado for reapresentado, revogar os tokens ativos da mesma família.
- Expor `POST /api/v1/auth/logout` para revogar a família associada ao refresh token apresentado e limpar o cookie usando o mesmo `Path` e atributos.
- Configurar o `Max-Age` do cookie com o tempo restante da validade absoluta da família; renovar o cookie não estende a expiração da sessão.
- A API recebe o refresh token em cookie nos endpoints de renovação e logout. Clientes web devem considerar a proteção contra CSRF conforme a política de origem e implantação; clientes mobile devem manter o token em armazenamento seguro do sistema operacional.

## Consequências

- A renovação e a revogação dependem de armazenamento persistente, substituindo qualquer armazenamento apenas em memória.
- A rotação limita o uso continuado de um refresh token roubado; detectar sua reutilização permite revogar a sessão associada.
- A renovação exige acesso ao armazenamento persistente e bloqueio do registro para impedir que o mesmo token seja usado simultaneamente.
- Registros expirados podem ser removidos por uma política de limpeza.
- O access token continua válido até expirar, mesmo após a revogação do refresh token, a menos que seja adotada uma estratégia adicional de revogação de access tokens.

## Referências

- [ADR 0001: Autenticação stateless com JWT](0001-jwt-stateless-authentication.md)
- `backend/src/main/java/api/financas/services/auth/RefreshTokenService.java`
- `backend/src/main/java/api/financas/entity/RefreshTokenEntity.java`
- `backend/src/main/resources/db/migration/V2__refresh_tokens.sql` (consolidada na [ADR 0018](0018-migracoes-consolidadas.md))
- `backend/src/main/java/api/financas/services/auth/JwtTokenProvider.java`