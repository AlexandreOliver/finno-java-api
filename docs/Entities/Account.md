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
| `openingBalance`  | `Money`         | `Integer`       | Saldo na data de abertura, em centavos; não muda depois do cadastro. Na API, `openingBalanceCents`. |
| `openedOn`        | `LocalDate`     | `date`          | Data local de abertura: a partir dela o saldo inicial existe ([ADR 0014](../decisions/0014-saldo-inicial-e-data-de-abertura.md)). |
| `createdAt`       | `Instant`       | `timestamp`     | Data de criação.                                        |
| `updatedAt`       | `Instant`       | `timestamp`     | Data de atualização.                                    |

## Regras e comportamento atual

- Os saldos são persistidos e trafegam em centavos inteiros ([ADR 0010](../decisions/0010-valores-em-centavos-na-api.md)). O cadastro de um local recebe `openingBalanceCents` e o recurso retorna o saldo em `balanceCents`.
- O saldo inicial é o saldo do local na data de abertura (`openedOn`, obrigatória no cadastro). Ele fica guardado, não cria uma receita nem uma movimentação, e só entra no histórico de saldo a partir do mês de abertura ([ADR 0014](../decisions/0014-saldo-inicial-e-data-de-abertura.md)).
- A abertura é uma data local (`"YYYY-MM-DD"`), a partir de 1970 e não futura. O limite é o dia seguinte em UTC, porque o cadastro não recebe fuso.
- Lançamentos com data anterior à abertura são aceitos e contam na própria data. O saldo atual é sempre o saldo inicial mais todos os lançamentos.
- O cadastro, a edição e a exclusão de movimentações atualizam o saldo da conta de forma atômica: receitas aumentam e despesas reduzem o saldo. Excluir uma movimentação reverte permanentemente seu efeito.
- No [livro-razão](./Ledger.md), o saldo guardado é sempre o saldo inicial mais a soma das linhas da conta, e a migração V7 conferiu isso para todas as contas ([ADR 0020](../decisions/0020-livro-razao.md)).
- [Transferências](./Transfer.md) movem dinheiro entre dois locais do mesmo usuário (saque, depósito em espécie, envio entre bancos). Elas debitam a origem e creditam o destino na mesma transação de banco, sem mudar a soma dos saldos e sem gerar receita ou despesa ([ADR 0007](../decisions/0007-transferencias-entre-locais.md)).
- Uma pessoa pode ter várias carteiras e contas bancárias.
- Nome e instituição são normalizados (sem espaços nas pontas e sem espaços repetidos); instituição em branco vira nula.
- A combinação nome e instituição, sem diferenciar maiúsculas, não se repete entre os locais do usuário (`409`). "Reserva" do Nubank e "Reserva" do Itaú podem coexistir; duas "Espécie" sem instituição, não.
- Corrente ou poupança não são distinguidas: o tipo é só `CASH` ou `BANK`.
- O saldo pode ser negativo, por exemplo, quando uma conta bancária usa limite.
- A conta “Principal” criada junto com o usuário é uma carteira (`CASH`) com saldo zero, aberta no dia do cadastro em UTC. A migração classifica contas existentes como `CASH` sem apagar seus dados.
- `GET /api/v1/accounts` lista os locais do usuário autenticado. `POST /api/v1/accounts` cria um local; nome, tipo, instituição (opcional, só para `BANK`), saldo inicial (`openingBalanceCents`) e data de abertura (`openedOn`) são informados no corpo. A resposta traz `balanceCents`, `openingBalanceCents` e `openedOn`.
- `PUT /api/v1/accounts/{id}` edita nome, instituição, saldo inicial e data de abertura, com as mesmas validações do cadastro. O tipo não muda. O saldo atual muda pela mesma diferença do saldo inicial, porque é o saldo inicial mais os lançamentos ([ADR 0015](../decisions/0015-edicao-e-exclusao-de-contas.md)).
- `DELETE /api/v1/accounts/{id}` exclui o local permanentemente, mas só com saldo zero e sem movimentações nem transferências, ou seja, sem nenhuma linha no livro-razão. Caso contrário, responde `409`. Local de outro usuário responde `404`.
- Os endpoints exigem JWT Bearer. A API obtém o proprietário da identidade autenticada e não recebe `ownerId` do cliente.
- Contas de investimento e cartões não fazem parte deste modelo inicial.

## Persistência e codigo

- Tabela: `accounts`, criada em `backend/src/main/resources/db/migration/V3__accounts.sql`, com o tipo, a instituição, a unicidade, os `CHECK`, o saldo inicial e a data de abertura.
- Modelo de domínio: `backend/src/main/java/api/financas/domain/AccountDomain.java`.
- Entidade JPA: `backend/src/main/java/api/financas/entity/AccountEntity.java`.
- Tipo: `backend/src/main/java/api/financas/enums/AccountType.java`.
- Serviço: `backend/src/main/java/api/financas/services/AccountService.java`.
- Testes: `backend/src/test/java/api/financas/AccountServiceTest.java`.
