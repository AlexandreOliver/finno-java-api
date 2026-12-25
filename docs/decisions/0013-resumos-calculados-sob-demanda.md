# ADR 0013: Resumos do painel calculados sob demanda, sem tabela de totais

- Status: Adotada. Desde a [ADR 0020](0020-livro-razao.md), as somas leem o livro-razão (`movements` e `ledger_entries`) em vez de `transactions` e `transfers`; continuam calculadas sob demanda, sem tabela de totais.

## Contexto

O painel mostra:

- receitas, despesas e resultado do mês, comparados com o mês anterior;
- despesas por categoria;
- a variação de cada conta no mês;
- o saldo total no fim de cada mês do ano.

A API não oferecia nenhum desses dados.

O saldo de fim de mês preocupa porque, calculado de forma ingênua, exige passar por todas as movimentações, e o volume tende a crescer. Por isso foram avaliadas duas formas de guardar dados já somados:

- um *snapshot* por conta no fim de cada mês, com saldo inicial, entradas, saídas e saldo final;
- uma tabela de totais mensais por conta, atualizada a cada lançamento.

## Decisão

- **Os resumos são calculados sob demanda, a partir de `transactions` e `transfers`, sem tabela de totais.** O banco faz as somas (`SUM ... GROUP BY`), e a aplicação recebe só as linhas agregadas: uma por tipo, por categoria, por conta ou por mês. Nunca recebe as movimentações.
- **Os meses são do calendário local de cada lançamento** (`paid_at` e `executed_at`, [ADR 0011](0011-data-hora-local-com-fuso.md)).
- **O saldo de fim de mês é calculado de trás para frente.** Ele é o saldo atual (a soma de `accounts.balance`) menos o que as movimentações mudaram depois daquele mês. A consulta lê só as movimentações a partir de janeiro do ano pedido. Para o ano corrente, isso é no máximo um ano de dados, não importa o tamanho do histórico.
- **Transferências ficam de fora do saldo total**, porque não mudam o total ([ADR 0007](0007-transferencias-entre-locais.md)). Elas entram na variação de cada conta, em campos próprios.
- **O índice `idx_transactions_account_paid_at` em `(account_id, paid_at)`** (migração V11) deixa as somas percorrerem só as movimentações das contas do usuário no período pedido. O dono é alcançado pela conta.
- **Rotas:**
  - `GET /api/v1/summary/monthly?month=YYYY-MM`;
  - `GET /api/v1/summary/balance-history?year=YYYY&timeZone=…`.

  O histórico recebe o fuso de quem consulta para saber qual é o mês corrente e não devolver meses que ainda não começaram. O contrato está em [resumos do painel](../flows/dashboard-summary.md).

## Alternativas descartadas

- **Snapshot de cada conta no fim do mês (saldo inicial, entradas, saídas e saldo final), gravado por um processo agendado.**
  - A API aceita lançamentos e edições com data passada. Um lançamento em março, feito em dezembro, invalidaria o snapshot de março e, pelo encadeamento do saldo inicial e final, os de todos os meses seguintes.
  - O processo agendado traria outras questões: o que fazer se o servidor estiver fora do ar na virada do mês, como evitar que várias instâncias rodem o mesmo processo, e em qual fuso o mês termina.
  - Até o fechamento, o mês corrente não teria snapshot.
- **Tabela de totais mensais por conta, atualizada na mesma transação de cada lançamento, guardando só o movimento do mês.** Resolve os problemas acima e deixa as consultas proporcionais ao número de meses. Foi descartada por ora para não duplicar dados: cada caminho de gravação teria de mantê-la em dia, seria preciso preencher os dados existentes, e uma divergência entre a tabela e as movimentações seria difícil de perceber. Continua sendo o próximo passo se as somas sob demanda ficarem lentas.
- **Calcular no frontend.** Exigiria baixar um ano de movimentações para desenhar o gráfico.

## Consequências

- Os resumos sempre refletem as movimentações atuais, inclusive edições retroativas, sem nenhum código de sincronização.
- O custo de cada consulta cresce com o número de movimentações do período pedido, não com o histórico inteiro. A exceção é o histórico de um ano antigo, que lê as movimentações daquele ano até hoje.
- Cada chamada de `summary/monthly` faz seis consultas agregadas (o mês, o mês anterior, categorias, movimentações por conta e transferências recebidas e enviadas) e mais uma para listar as contas.
- **Limitação (resolvida pela [ADR 0014](0014-saldo-inicial-e-data-de-abertura.md)): o saldo inicial de uma conta conta desde o começo do histórico.** A API guarda só o saldo atual, não o inicial nem a data em que o dinheiro passou a existir. Uma conta criada em junho com R$ 1.000 de saldo inicial aparece nesses R$ 1.000 também em janeiro. Corrigir isso exige guardar o saldo inicial e a data de abertura da conta.
- Se o volume crescer a ponto de as somas ficarem lentas, a tabela de totais mensais acima pode ser adotada sem mudar o contrato das rotas.

## Referências

- Contrato: [resumos do painel](../flows/dashboard-summary.md)
- Código: `SummaryController`, `SummaryService` e as consultas `sumByType`, `sumByCategory`, `sumNetByAccount` e `sumNetByMonthSince` em `TransactionRepository`, além de `sumIncomingByAccount` e `sumOutgoingByAccount` em `TransferRepository`
- Testes: `backend/src/test/java/api/financas/SummaryServiceTest.java`
