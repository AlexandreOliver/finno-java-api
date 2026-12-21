# Local de dinheiro (`Account`)

Representa um local onde a pessoa mantém dinheiro, em espécie ou num banco. Os locais remontam o patrimônio líquido: quanto há e onde está. Cada local pertence a um usuário. A decisão está na [ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md).

## Atributos

| Atributo          | Tipo no domínio | Persistência    | Observações                                             |
|-------------------|-----------------|-----------------|---------------------------------------------------------|
| `id`              | `UUID`          | `uuid`          | Gerado na persistência.                                 |
| `label`           | `String`        | `varchar(100)`  | Nome livre, como "Nubank", "Itaú" ou "Espécie". Único por usuário junto com a instituição. |
| `type`            | `AccountType`   | `varchar(20)`   | `CASH` (dinheiro físico) ou `BANK` (conta bancária).    |
| `institutionName` | `String?`       | `varchar(120)`  | Instituição; opcional para `BANK`, sempre nula para `CASH`. |
| `ownerId`         | `UUID`          | `uuid`          | Usuário proprietário, definido a partir do JWT.         |
| `balance`         | `Money`         | `Integer`       | Saldo atual em centavos; na API, `balanceCents` (inteiro). |
| `createdAt`       | `Instant`       | `timestamp`     | Data de criação.                                        |
| `updatedAt`       | `Instant`       | `timestamp`     | Data de atualização.                                    |

## Regras e comportamento atual

- Os saldos são persistidos e trafegam em centavos inteiros ([ADR 0010](../decisions/0010-valores-em-centavos-na-api.md)). O cadastro de um local recebe `openingBalanceCents` e o recurso retorna o saldo em `balanceCents`.
- O saldo inicial representa o valor informado para aquele local no momento do cadastro; não cria uma receita nem uma movimentação.
- O cadastro, a edição e a exclusão de movimentações atualizam o saldo da conta de forma atômica: receitas aumentam e despesas reduzem o saldo. Excluir uma movimentação reverte permanentemente seu efeito.
- [Transferências](./Transfer.md) movem dinheiro entre dois locais do mesmo usuário (saque, depósito em espécie, envio entre bancos). Elas debitam a origem e creditam o destino na mesma transação de banco, sem mudar a soma dos saldos e sem gerar receita ou despesa ([ADR 0007](../decisions/0007-transferencias-entre-locais.md)).
- Uma pessoa pode ter várias carteiras e contas bancárias.
- Nome e instituição são normalizados (sem espaços nas pontas e sem espaços repetidos); instituição em branco vira nula.
- A combinação nome e instituição, sem diferenciar maiúsculas, não se repete entre os locais do usuário (`409`). "Reserva" do Nubank e "Reserva" do Itaú podem coexistir; duas "Espécie" sem instituição, não.
- Corrente ou poupança não são distinguidas: o tipo é só `CASH` ou `BANK`.
- O saldo pode ser negativo, por exemplo, quando uma conta bancária usa limite.
- A conta “Principal” criada junto com o usuário é uma carteira (`CASH`) com saldo zero. A migração classifica contas existentes como `CASH` sem apagar seus dados.
- `GET /api/v1/accounts` lista os locais do usuário autenticado. `POST /api/v1/accounts` cria um local; nome, tipo, instituição (opcional, só para `BANK`) e saldo inicial são informados no corpo.
- Nesta etapa não há endpoints para editar ou excluir locais.
- Os endpoints exigem JWT Bearer. A API obtém o proprietário da identidade autenticada e não recebe `ownerId` do cliente.
- Contas de investimento e cartões não fazem parte deste modelo inicial.

## Persistência e codigo

- Tabela: `accounts`, criada em `backend/src/main/resources/db/migration/V2__create-accounts-table.sql`, ampliada em `V6__add_account_type_and_institution.sql` e com a unicidade e o `CHECK` de `V9__accounts_unique_label_per_institution.sql`.
- Modelo de domínio: `backend/src/main/java/api/financas/domain/AccountDomain.java`.
- Entidade JPA: `backend/src/main/java/api/financas/entity/AccountEntity.java`.
- Tipo: `backend/src/main/java/api/financas/enums/AccountType.java`.
- Serviço: `backend/src/main/java/api/financas/services/AccountService.java`.
- Testes: `backend/src/test/java/api/financas/AccountServiceTest.java`.
