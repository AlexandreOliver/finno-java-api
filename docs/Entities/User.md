# Entidade `User`

Representa uma pessoa cadastrada na API. No estado atual, a entidade e usada para cadastro e autenticacao.

## Atributos

| Atributo      | Tipo no dominio  | Persistencia   | Observacoes                                                            |
|---------------|------------------|----------------|------------------------------------------------------------------------|
| `id`          | `UUID`           | `uuid`         | Gerado na persistencia.                                                |
| `name`        | `String`         | `varchar(100)` | Obrigatorio.                                                           |
| `email`       | `Email`          | `varchar(120)` | Obrigatorio e unico; normalizado para minusculas pelo objeto de valor. |
| `password`    | `PasswordHash`   | `varchar(72)`  | Armazena o hash BCrypt, nunca a senha em texto puro.                   |
| `createdAt`   | `Instant`        | `timestamp`    | Data de criacao.                                                       |
| `updatedAt`   | `Instant`        | `timestamp`    | Data de atualizacao.                                                   |

## Regras e comportamento atual

- O cadastro rejeita um email que ja esteja registrado.
- A senha e transformada em hash antes de ser persistida.
- A resposta de cadastro expõe apenas o `id`.
- `GET /api/v1/users/me` devolve `id`, `name` e `email` do usuário autenticado; nunca a senha ou o hash dela. Sem token válido, responde `401`.
- Os campos de nome e email tem limites de tamanho definidos na requisição e no banco.

## Persistencia e codigo

- Tabela: `users`, criada em `backend/src/main/resources/db/migration/V1__create-users-table.sql`.
- Modelo de domínio: `backend/src/main/java/api/financas/domain/UserDomain.java`.
- Entidade JPA: `backend/src/main/java/api/financas/entity/UserEntity.java`.
- Persistência: `backend/src/main/java/api/financas/persistence/UserRepository.java`.
- Rota `users/me`: `backend/src/main/java/api/financas/controllers/UserController.java` e `UserService.toCurrentUser`.
