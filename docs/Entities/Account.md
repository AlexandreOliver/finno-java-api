# Entidade `Account`

Representa uma conta associada a um user.

## Atributos

| Atributo    | Tipo no dominio | Persistencia   | Observacoes                              |
|-------------|-----------------|----------------|------------------------------------------|
| `id`        | `UUID`          | `uuid`         | Gerado na persistencia.                  |
| `label`     | `String`        | `varchar(100)` | Obrigatorio.                             |
| `ownerId`   | `UUID`          | `uuid`         | Obrigatorio.                             |
| `balance`   | `Money`         | `Integer`      | Valor monetario, persistido em centavos. |
| `createdAt` | `Instant`       | `timestamp`    | Data de criacao.                         |
| `updatedAt` | `Instant`       | `timestamp`    | Data de atualizacao.                     |

## Regras e comportamento atual

- Os valores monetários serão salvos em centavos, por isso balance é do tipo Integer no banco de dados.
- Um único [User](./User.md) pode ter várias contas associadas a si.
- Uma Account poderá ter balance negativo.

## Persistência e codigo

- Tabela: `accounts`, criada em `backend/src/main/resources/db/migration/V2__create-accounts-table.sql`.
- Modelo de domínio: `backend/src/main/java/api/financas/domain/AccountDomain.java`.
- Entidade JPA: `backend/src/main/java/api/financas/entity/AccountEntity.java`.
