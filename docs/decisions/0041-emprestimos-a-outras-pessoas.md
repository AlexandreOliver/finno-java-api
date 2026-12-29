# ADR 0041: Empréstimos a outras pessoas

- Status: Adotada
- Acrescenta uma parte ao patrimônio da [ADR 0037](0037-saldo-disponivel-reserva-e-investido.md) e usa as transferências da [ADR 0007](0007-transferencias-entre-locais.md).

## Contexto

O usuário empresta dinheiro a um amigo, que devolve em algum momento. Lançar a saída como despesa e a devolução como receita distorce os dois totais: a devolução não é renda, e o que foi emprestado ainda é dele.

As escolhas do usuário:

1. A devolução não conta como receita.
2. Uma conta só para todos os empréstimos. Com uma conta por pessoa, depois de meses haveria muitas contas acumuladas.
3. Cada empréstimo tem o nome da pessoa. As despesas continuam sem esse campo, por enquanto.

## Decisão

- **Emprestar é uma transferência para a conta "A receber"**, do tipo novo `RECEIVABLE`, e a devolução é uma transferência de volta. As duas ficam fora de receitas e despesas pela regra que já existia.
- **A conta é criada no primeiro empréstimo**, uma por usuário (índice único parcial). Ela só muda por empréstimos: cadastro, edição, transferências, transações, planejados e o simulador a recusam com `400`, e os formulários não a oferecem. Assim, o saldo dela é sempre a soma do que falta de cada empréstimo.
- **O empréstimo é a própria transferência, sem tabela nova.** `movements` ganha `counterparty`, o nome da pessoa, e `loan_id`, que liga cada devolução ou baixa ao empréstimo que ela abate. O que falta é o valor do empréstimo menos a soma delas.
- **O que não vai voltar vira despesa** (a baixa), na conta "A receber" e numa categoria escolhida. É o único momento em que um empréstimo conta como gasto.
- Devoluções e baixas podem ser parciais. Não passam do que falta nem têm data anterior à do empréstimo (`400`). O que for devolvido a mais, como juros, é uma receita comum.
- **"A receber" é a quarta parte do patrimônio.** Conta no total, mas não no disponível, na reserva nem no investido. Sem contas de reserva, a reserva é o patrimônio sem o emprestado.
- **A previsão não supõe a devolução**, porque ela não tem data: o valor continua em "A receber" em todos os meses.
- **Excluir usa as rotas que já existem:** `DELETE /transfers/{id}` para o empréstimo e a devolução, `DELETE /transactions/{id}` para a baixa. Um empréstimo com devoluções ou baixas responde `409` até elas serem excluídas. Nenhum dos três é editado; a categoria da baixa pode ser trocada em lote ([ADR 0035](0035-troca-de-categoria-em-lote.md)).
- A tela junta os empréstimos em aberto por pessoa, sem diferenciar maiúsculas. O nome é um texto livre, com sugestão dos já usados.

## Alternativas descartadas

- **Uma conta por pessoa:** dispensaria os campos novos, mas as contas se acumulariam.
- **Uma categoria "Empréstimo" ignorada nos totais:** cada soma de receitas e despesas precisaria da exceção, e nada diria quanto falta voltar.
- **Uma tabela de empréstimos:** repetiria valor, data e conta que a transferência já tem, com o risco de os dois divergirem.
- **Só o nome de quem recebeu, em toda saída:** não diz se foi empréstimo, presente ou a parte de uma conta.
- **Um cadastro de pessoas:** o nome basta enquanto só os empréstimos o usam.

## Consequências

- Emprestar diminui o disponível, mas não o limite do dia no [calendário](0036-calendario-de-limite-diario.md), como as outras transferências. A baixa aparece no dia, sem mudar o limite.
- A baixa entra nas metas de gasto e no gasto médio do mês em que é registrada.
- Dinheiro emprestado da reserva diminui o guardado do mês, e a devolução para ela o aumenta.
- Um empréstimo que sai do cartão entra na fatura como item, sem parcelas.
- Empréstimos que o usuário pega de outras pessoas ficam fora desta decisão.

## Referências

- Migração: `backend/src/main/resources/db/migration/V18__loans.sql`
- Regras e rotas: `LoanService` e `LoanController`
- Telas: `frontend/src/features/loans/`
- Testes: `LoanIntegrationTest` e `loans.test.tsx`
