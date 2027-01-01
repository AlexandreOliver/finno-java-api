# Local de dinheiro (`Account`)

Representa um local onde a pessoa mantém dinheiro, em espécie ou num banco, ou um cartão de crédito, onde ela deve ([ADR 0025](../decisions/0025-cartao-de-credito-e-compras-parceladas.md)). Os locais remontam o patrimônio líquido: quanto há e onde está. Cada local pertence a um usuário. A decisão está na [ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md).

## Atributos

| Atributo          | Tipo no domínio | Persistência    | Observações                                             |
|-------------------|-----------------|-----------------|---------------------------------------------------------|
| `id`              | `UUID`          | `uuid`          | Gerado na persistência.                                 |
| `label`           | `String`        | `varchar(100)`  | Nome livre, como "Nubank", "Itaú" ou "Espécie". Único por usuário junto com a instituição. |
| `type`            | `AccountType`   | `varchar(20)`   | `CASH` (dinheiro físico), `BANK` (conta bancária), `INVESTMENT` (investimento, como um CDB; [ADR 0030](../decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md)), `CREDIT_CARD` (cartão de crédito), `POT` (caixinha; [ADR 0044](../decisions/0044-caixinha.md)) ou `RECEIVABLE` (o que se emprestou). |
| `institutionName` | `String?`       | `varchar(120)`  | Instituição; opcional para `BANK`, `INVESTMENT`, `CREDIT_CARD` e `POT`, sempre nula para `CASH`. |
| `ownerId`         | `UUID`          | `uuid`          | Usuário proprietário, definido a partir do JWT.         |
| `balance`         | `Money`         | `Integer`       | Saldo atual em centavos; na API, `balanceCents` (inteiro). |
| `openingBalance`  | `Money`         | `Integer`       | Saldo na data de abertura, em centavos; não muda depois do cadastro. Na API, `openingBalanceCents`. |
| `openedOn`        | `LocalDate`     | `date`          | Data local de abertura: a partir dela o saldo inicial existe ([ADR 0014](../decisions/0014-saldo-inicial-e-data-de-abertura.md)). |
| `closingDay`      | `Integer?`      | `integer`       | Dia de fechamento da fatura (1 a 31); obrigatório no cartão e nulo nos outros tipos. |
| `dueDay`          | `Integer?`      | `integer`       | Dia de vencimento da fatura (1 a 31); obrigatório no cartão e nulo nos outros tipos. |
| `emergencyReserve` | `boolean`     | `emergency_reserve` | Faz parte da reserva de emergência; falsa por padrão e proibida no cartão ([ADR 0030](../decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md)). |
| `wealthTreatment` | `WealthTreatment` | `wealth_treatment` | `AVAILABLE`, `NET_WORTH_ONLY` ou `OUTSIDE`: disponível, só patrimônio ou fora dele ([ADR 0043](../decisions/0043-tratamento-das-contas.md)). |
| `countsAsAvailable` | `boolean`    | `counts_as_available` | Cópia de `wealthTreatment` para a versão anterior da API: verdadeira só num investimento disponível. |
| `createdAt`       | `Instant`       | `timestamp`     | Data de criação.                                        |
| `updatedAt`       | `Instant`       | `timestamp`     | Data de atualização.                                    |

## Regras e comportamento atual

- Os saldos são persistidos e trafegam em centavos inteiros ([ADR 0010](../decisions/0010-valores-em-centavos-na-api.md)). O cadastro de um local recebe `openingBalanceCents` e o recurso retorna o saldo em `balanceCents`.
- O saldo inicial é o saldo do local na data de abertura (`openedOn`, obrigatória no cadastro). Ele fica guardado, não cria uma receita nem uma movimentação, e só entra no histórico de saldo a partir do mês de abertura ([ADR 0014](../decisions/0014-saldo-inicial-e-data-de-abertura.md)).
- A abertura é uma data local (`"YYYY-MM-DD"`), a partir de 1970 e não futura. O limite é o dia seguinte em UTC, porque o cadastro não recebe fuso.
- Lançamentos com data anterior à abertura são aceitos e contam na própria data. O saldo atual é sempre o saldo inicial mais todos os lançamentos.
- O cadastro, a edição e a exclusão de movimentações atualizam o saldo da conta de forma atômica: receitas aumentam e despesas reduzem o saldo. Excluir uma movimentação reverte permanentemente seu efeito.
- No [livro-razão](./Ledger.md), o saldo guardado é sempre o saldo inicial mais a soma das linhas da conta, e a migração V7 conferiu isso para todas as contas ([ADR 0020](../decisions/0020-livro-razao.md)).
- [Transferências](./Transfer.md) movem dinheiro entre dois locais do mesmo usuário (saque, depósito em espécie, envio entre bancos). Elas debitam a origem e creditam o destino na mesma transação de banco, sem mudar a soma dos saldos e sem gerar receita ou despesa ([ADR 0007](../decisions/0007-transferencias-entre-locais.md)). A exceção é a recarga de uma conta [fora do patrimônio](#fora-do-patrimônio).
- Uma pessoa pode ter várias carteiras e contas bancárias.
- Nome e instituição são normalizados (sem espaços nas pontas e sem espaços repetidos); instituição em branco vira nula.
- A combinação nome e instituição, sem diferenciar maiúsculas, não se repete entre os locais do usuário (`409`). "Reserva" do Nubank e "Reserva" do Itaú podem coexistir; duas "Espécie" sem instituição, não.
- Corrente ou poupança não são distinguidas: o tipo é `CASH`, `BANK`, `INVESTMENT`, `CREDIT_CARD` ou `POT`. Um investimento é uma conta como as outras: entra no patrimônio, recebe transferências e lançamentos, e os rendimentos são lançados à mão como receita, numa categoria de receita do usuário (como Rendimentos).
- Uma caixinha (`POT`) guarda dinheiro que já tem destino: é `NET_WORTH_ONLY` ou `OUTSIDE`, nunca `AVAILABLE`, e a opção é obrigatória. Uma conta `BANK` ou `CASH` pode virar `POT` na edição, com os lançamentos; nenhuma outra troca de tipo é aceita (`400`, [ADR 0044](../decisions/0044-caixinha.md)).
- O saldo pode ser negativo, por exemplo, quando uma conta bancária usa limite.
- A conta “Principal” criada junto com o usuário é uma carteira (`CASH`) com saldo zero, aberta no dia do cadastro em UTC. A migração classifica contas existentes como `CASH` sem apagar seus dados.
- `GET /api/v1/accounts` lista os locais do usuário autenticado. `POST /api/v1/accounts` cria um local; nome, tipo, instituição (opcional, não vale para `CASH`), saldo inicial (`openingBalanceCents`), data de abertura (`openedOn`), `emergencyReserve` (opcional, falso por padrão), `wealthTreatment` (opcional; sem ele, vale o padrão do tipo ou `countsAsAvailable`) e, no cartão, `closingDay` e `dueDay` são informados no corpo. A resposta traz `balanceCents`, `upcomingCents`, `openingBalanceCents`, `openedOn`, `closingDay`, `dueDay`, `emergencyReserve`, `countsAsAvailable` e `wealthTreatment`.
- `PUT /api/v1/accounts/{id}` edita nome, instituição, saldo inicial, data de abertura, `emergencyReserve` e `wealthTreatment` (nulos mantêm o valor) e, no cartão, os dias de fechamento e vencimento, com as mesmas validações do cadastro. O tipo (`type`) só muda de `CASH` ou `BANK` para `POT` ([ADR 0044](../decisions/0044-caixinha.md)). O saldo atual muda pela mesma diferença do saldo inicial, porque é o saldo inicial mais os lançamentos ([ADR 0015](../decisions/0015-edicao-e-exclusao-de-contas.md)).
- `DELETE /api/v1/accounts/{id}` exclui o local permanentemente, mas só com saldo zero e sem movimentações nem transferências, ou seja, sem nenhuma linha no livro-razão, e sem receitas ou despesas planejadas ([ADR 0026](../decisions/0026-receitas-e-despesas-planejadas.md)). Caso contrário, responde `409`. Local de outro usuário responde `404`.
- Os endpoints exigem JWT Bearer. A API obtém o proprietário da identidade autenticada e não recebe `ownerId` do cliente.

### Reserva de emergência

- Qualquer conta que não seja cartão pode ser marcada como reserva de emergência (`400` no cartão). As contas marcadas formam a reserva: o saldo delas é o realizado da meta de reserva, e as transferências para elas, menos as que saem, são o guardado da meta de poupança ([metas](./Goal.md)). Rendimentos aumentam a reserva, mas não contam como guardado.
- Sem nenhuma conta marcada, a reserva é o patrimônio total, e a poupança é a sobra do mês ([ADR 0030](../decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md)).

### Disponível, reserva e investido

- Fora os [empréstimos](#empréstimos), o patrimônio se divide em três ([ADR 0037](../decisions/0037-saldo-disponivel-reserva-e-investido.md)): a **reserva** são as contas marcadas; o **investido**, as outras contas `NET_WORTH_ONLY`, como os investimentos; o **disponível**, as `AVAILABLE`, com a dívida dos cartões descontada.
- O cartão de crédito é sempre `AVAILABLE`, e a reserva, sempre `NET_WORTH_ONLY` (`400` nos outros casos).

### Fora do patrimônio

- Uma conta `OUTSIDE`, como um cartão de transporte, não entra no disponível nem no patrimônio ([ADR 0043](../decisions/0043-tratamento-das-contas.md)). Transferir para ela é uma recarga: exige uma categoria de despesa e conta como despesa.
- As despesas lançadas nela só mudam o saldo dela e não somam em nenhum total. Receitas são recusadas (`400`): o dinheiro só entra por transferência ou pelo saldo inicial. Ela não é origem de transferências nem entra em empréstimos, reembolsos, planejados ou no simulador (`400`).
- Com lançamentos ou planejados, a conta não entra nem sai de `OUTSIDE` (`409`).

### Empréstimos

- A conta `RECEIVABLE` ("A receber") guarda o que outras pessoas devem ao usuário ([ADR 0041](../decisions/0041-emprestimos-a-outras-pessoas.md)). É criada no primeiro empréstimo, uma por usuário, e é uma parte própria do patrimônio, fora do disponível.
- Ela só muda por `/api/v1/loans`: não pode ser cadastrada nem editada, nem usada em transações, transferências, planejados ou no simulador (`400`). Sem empréstimos, pode ser excluída.

### Cartão de crédito

- O saldo do cartão é negativo: é o que se deve. Um saldo inicial negativo é uma dívida de antes da abertura ([ADR 0025](../decisions/0025-cartao-de-credito-e-compras-parceladas.md)).
- Despesas no cartão podem ser parceladas: uma linha por parcela no livro-razão, uma por mês a partir da data da compra ([Transaction](./Transaction.md)).
- O saldo guardado conta todas as parcelas, inclusive as de meses futuros. Na API, `balanceCents` desconta as parcelas dos meses seguintes ao mês corrente, e `upcomingCents` traz essa soma (zero nas contas sem parcelas futuras).
- `GET /api/v1/accounts/{id}/invoices?timeZone=` calcula as faturas: cada linha cai na fatura do mês dela se for antes do dia de fechamento, senão na do mês seguinte; transferências para o cartão são pagamentos e quitam as faturas mais antigas primeiro. Cada fatura traz `month`, `closingOn`, `dueOn`, `status` (`OPEN`, `FUTURE`, `CLOSED`, `OVERDUE` ou `PAID`), `totalCents`, `paidCents` e os itens (parcelas, compras, estornos e o saldo inicial devedor). Conta que não é cartão responde `400`.
- Pagar a fatura é uma [transferência](./Transfer.md) de outra conta para o cartão.

## Persistência e codigo

- Tabela: `accounts`, criada em `backend/src/main/resources/db/migration/V3__accounts.sql`, com o tipo, a instituição, a unicidade, os `CHECK`, o saldo inicial e a data de abertura. A `V9__credit_cards.sql` acrescenta `CREDIT_CARD` e os dias de fechamento e vencimento; a `V14__emergency_reserve.sql`, o tipo `INVESTMENT`, e a coluna `emergency_reserve`; a `V16__available_investments.sql`, a coluna `counts_as_available`; a `V20__wealth_treatment.sql`, a `wealth_treatment`.
- Modelo de domínio: `backend/src/main/java/api/financas/domain/AccountDomain.java`.
- Entidade JPA: `backend/src/main/java/api/financas/entity/AccountEntity.java`.
- Tipo: `backend/src/main/java/api/financas/enums/AccountType.java`.
- Serviço: `backend/src/main/java/api/financas/services/AccountService.java`.
- Faturas: `backend/src/main/java/api/financas/services/CardInvoiceService.java`.
- Testes: `backend/src/test/java/api/financas/AccountServiceTest.java` e `CreditCardIntegrationTest.java`.
