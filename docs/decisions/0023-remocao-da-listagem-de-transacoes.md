# ADR 0023: Remoção de `GET /api/v1/transactions`

- Status: Adotada

## Contexto

Desde a [ADR 0021](0021-saldo-por-conta-e-lista-unificada.md), a API tinha duas listagens paginadas com regras quase iguais:

- `GET /api/v1/transactions`, só com receitas e despesas ([ADR 0012](0012-listagem-paginada-de-movimentacoes.md));
- `GET /api/v1/movements`, com receitas, despesas e transferências na mesma paginação.

As telas de Transações e Contas já usavam só a segunda ([ADR 0022](0022-tela-de-contas-e-painel-lateral.md)). A única tela que ainda chamava `GET /transactions` era a visão geral, para as cinco últimas transações do mês. Manter as duas listagens significava manter duas consultas, dois DTOs de página e dois conjuntos de testes para o mesmo trabalho.

## Decisão

- `GET /api/v1/transactions` sai da API. `POST`, `PUT` e `DELETE` em `/api/v1/transactions` continuam: a gravação de receitas e despesas não muda.
- A visão geral busca os cinco últimos lançamentos do mês em `GET /api/v1/movements`. O bloco passa a se chamar "Últimos lançamentos" e mostra também as transferências, com a rota "Origem → Destino", sem botões de editar ou excluir, como antes.
- Os limites de página, tamanho e busca (página a partir de 0, de 1 a 100 itens com padrão 50, busca até 200 caracteres) passam a ser declarados em `MovementSearchRequest`. As regras da ADR 0012 sobre filtros, totais e ordem estável valem agora para `GET /movements`.
- Saíram do backend `TransactionSearch` e sua implementação, `TransactionFilter`, `TransactionTotals`, `TransactionSearchRequest` e `TransactionPageResponse`. No frontend, saíram `fetchTransactions`, os tipos `TransactionQuery` e `TransactionPage` e a tabela `TransactionsTable`. A visão geral usa `MovementsTable`, cuja coluna de ações agora é opcional.

## Alternativas descartadas

- **Manter a rota por compatibilidade.** O único cliente da API é o frontend deste repositório, que já não a usa. Mantê-la só preservaria código e testes sem uso.
- **Na visão geral, buscar em `/movements` só receitas e despesas.** O filtro `type` aceita um único tipo, então seriam duas chamadas ou um parâmetro novo na API. Mostrar as transferências também é coerente com a tela de Transações, que abre no mesmo mês pelo "Ver todas".

## Consequências

- Uma chamada a `GET /api/v1/transactions` passa a responder `405 Method Not Allowed`, porque o caminho continua existindo para `POST`.
- A visão geral pode mostrar uma transferência entre os cinco últimos lançamentos; ela não entra em receitas nem em despesas, como no resto da aplicação ([ADR 0007](0007-transferencias-entre-locais.md)).
- O frontend e a API precisam ir juntos para produção: um frontend antigo com a API nova perderia o bloco da visão geral. Como os dois saem da `main`, o deploy do frontend na Vercel e o da API no Cloud Run acontecem no mesmo merge; por alguns minutos, a visão geral publicada antes do novo frontend pode mostrar o erro do bloco, com o botão de tentar de novo.
