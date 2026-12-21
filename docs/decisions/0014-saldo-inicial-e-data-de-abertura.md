# ADR 0014: Saldo inicial e data de abertura das contas

- Status: Adotada

## Contexto

A conta guardava só o saldo atual (`balance`). O saldo informado no cadastro (`openingBalanceCents`) virava o saldo atual e não ficava registrado. Também não havia a data a partir da qual esse dinheiro existia.

Por isso o histórico de saldo ([ADR 0013](0013-resumos-calculados-sob-demanda.md)) contava o saldo inicial desde o começo do histórico. Uma conta criada em junho com R$ 1.000 aparecia com esses R$ 1.000 também em janeiro.

## Decisão

- **A conta guarda `opening_balance` (centavos) e `opened_on` (data local).** O saldo inicial é o saldo da conta na data de abertura. Ele não muda depois do cadastro e não é uma movimentação.
- **`POST /api/v1/accounts` exige `openedOn`** (`"YYYY-MM-DD"`) junto com `openingBalanceCents`. A resposta passa a trazer `openingBalanceCents` e `openedOn`.
- **A data é local e não tem hora**, como o dia de abrir uma conta no banco. Ela é comparada com a data local dos lançamentos ([ADR 0011](0011-data-hora-local-com-fuso.md)).
- **A abertura não pode ser futura nem anterior a 1970.** Como o cadastro não recebe fuso, o limite é o dia seguinte em UTC, que é a data mais adiantada em qualquer fuso.
- **O histórico de saldo só soma o saldo inicial a partir do mês de abertura.** Nos meses anteriores, a conta contribui só com os lançamentos que já tiver.
- **Lançamentos anteriores à abertura continuam aceitos.** Cada lançamento conta na própria data, e o saldo atual continua sendo o saldo inicial mais todos os lançamentos.
- **A conta criada no cadastro do usuário** abre com saldo zero no dia do cadastro em UTC. Com saldo zero, a data não muda o histórico.
- **Migração das contas existentes (V12):**
  - o saldo inicial é derivado: o saldo atual menos as movimentações, menos as transferências recebidas e mais as enviadas;
  - a abertura é o dia da criação ou o do primeiro lançamento da conta, o que vier antes.

## Alternativas descartadas

- **Recusar lançamentos anteriores à abertura.** Seria o modelo mais rígido: o saldo inicial seria exatamente o saldo naquele dia. Mas não há rota para editar a conta, e quem abrisse uma conta hoje não conseguiria lançar a despesa de ontem. Fica para quando existir a edição de contas.
- **Registrar o saldo inicial como uma movimentação de abertura.** Somaria o saldo inicial às receitas do mês e exigiria uma categoria especial. O saldo inicial não é renda.
- **Usar `created_at` como data de abertura.** É o momento do cadastro no sistema, não o dia em que o dinheiro passou a existir. Também é um instante em UTC, não uma data local.
- **Abertura opcional.** Sem data, o histórico voltaria a contar o saldo inicial desde sempre. Uma data é sempre conhecida por quem cadastra.

## Consequências

- O histórico de saldo deixa de mostrar o saldo inicial antes de a conta existir. A limitação registrada na ADR 0013 está resolvida.
- O contrato de `POST /api/v1/accounts` muda de forma incompatível: sem `openedOn`, a rota responde `400`. O cliente do frontend foi atualizado. As telas ainda usam dados de exemplo.
- Se houver lançamentos anteriores à abertura, o histórico os mostra antes do saldo inicial. Isso não é um erro de cálculo, mas pode surpreender. A edição da conta (data e saldo inicial) ainda não existe.
- O saldo inicial derivado pela migração depende de os saldos estarem consistentes com os lançamentos, o que os serviços garantem desde a ADR 0006.

## Referências

- [Entidade Account](../Entities/Account.md)
- [Resumos do painel](../flows/dashboard-summary.md)
- Migração: `backend/src/main/resources/db/migration/V3__accounts.sql` (consolidada na [ADR 0018](0018-migracoes-consolidadas.md))
- Testes: `AccountServiceTest`, `SummaryServiceTest`, `RegistrationUseCaseTest` e `MoneyJsonContractTest` em `backend/src/test/java/api/financas/`, e `frontend/src/features/accounts/api/accountsApi.test.ts`
