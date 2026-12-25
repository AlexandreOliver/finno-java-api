# Rotas e dados pendentes para o frontend

- Status: concluída. As telas usam a API desde a [ADR 0016](../decisions/0016-frontend-ligado-a-api.md); a página fica como registro do que foi preciso.

As telas do frontend foram desenhadas sobre um contrato de dados próprio e dados de exemplo guardados em memória. Esta página comparou esse contrato com a API (`AccountController`, `CategoryController`, `TransactionController`, `TransferController` e seus DTOs) e listou o que faltava para trocar os dados de exemplo por dados reais.

Tudo foi resolvido. Os dados de exemplo saíram, e `frontend/src/features/finance/model.ts` reexporta os tipos dos clientes HTTP ([ADR 0016](../decisions/0016-frontend-ligado-a-api.md)). Uma nova necessidade de dados do frontend deve entrar no roadmap ou em uma ADR, não aqui.

## O que a API oferece hoje

| Rota | Resumo |
|---|---|
| `GET /api/v1/users/me` | `id`, `name` e `email` do usuário autenticado |
| `GET /api/v1/accounts` | Contas do usuário, em ordem de criação: `id`, `label`, `type` (`CASH` ou `BANK`), `institutionName`, `balanceCents`, `openingBalanceCents` e `openedOn` |
| `PUT /api/v1/accounts/{id}` e `DELETE /api/v1/accounts/{id}` | Edita nome, instituição, saldo inicial e data de abertura; exclui uma conta com saldo zero e sem lançamentos ([ADR 0015](../decisions/0015-edicao-e-exclusao-de-contas.md)) |
| `POST /api/v1/accounts` | Cria uma conta com `label`, `type`, `institutionName`, `openingBalanceCents` e `openedOn` ([ADR 0014](../decisions/0014-saldo-inicial-e-data-de-abertura.md)) |
| `GET /api/v1/categories` | Categorias do sistema e do usuário: `id`, `label`, `description`, `appliesTo`, `custom` ([ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md)) |
| `POST /api/v1/categories` | Cria uma categoria do usuário com `label`, `description` e `appliesTo`; nome repetido responde `409` |
| `DELETE /api/v1/categories/{id}` | Exclui uma categoria do usuário sem uso |
| `GET /api/v1/movements` | Receitas, despesas e transferências em páginas, mais recentes primeiro, com filtros `from`, `to`, `type`, `accountId` (repetível), `categoryId` e `q`, `page` e `size`; a resposta traz os totais de entradas, saídas e transferências do filtro ([lista unificada](../Entities/Ledger.md#lista-unificada)). Substituiu `GET /api/v1/transactions` ([ADR 0023](../decisions/0023-remocao-da-listagem-de-transacoes.md)) |
| `POST /api/v1/transactions` | Cria uma transação; a categoria é informada por `categoryId` |
| `PUT /api/v1/transactions/{id}` | Edita uma transação e reajusta os saldos |
| `DELETE /api/v1/transactions/{id}` | Exclui permanentemente uma transação e reverte o saldo ([ADR 0006](../decisions/0006-exclusao-de-movimentacoes.md)) |
| `GET /api/v1/summary/monthly?month=YYYY-MM` | Totais do mês e do anterior, despesas por categoria e variação de cada conta ([ADR 0013](../decisions/0013-resumos-calculados-sob-demanda.md)) |
| `GET /api/v1/summary/balance-history?year=YYYY&timeZone=…` | Saldo total no fim de cada mês do ano |
| `GET`, `POST` e `DELETE /api/v1/transfers` | Lista, registra e exclui transferências entre contas ([ADR 0007](../decisions/0007-transferencias-entre-locais.md)) |

## Dados que o frontend precisava

### Categorias

Resolvido pela [ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md): a API lista, cria e exclui categorias, cada uma com `appliesTo`, e as transações usam `categoryId`. A cor continua sendo resolvida no frontend, pela ordem das categorias de cada tipo ([ADR 0016](../decisions/0016-frontend-ligado-a-api.md)). O `Category` do frontend tem `description` e `custom`.

### Contas

| Contrato do frontend | API atual | Lacuna |
|---|---|---|
| `kind`: `CHECKING`, `SAVINGS` ou `CASH` (corrente, poupança, dinheiro) | `type`: `CASH` ou `BANK` | Resolvido pela [ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md): as telas usam `CASH`/`BANK` ("Espécie" e "Banco") |
| Variação de cada conta no mês | `changeCents` em `GET /api/v1/summary/monthly` | Resolvido pela [ADR 0013](../decisions/0013-resumos-calculados-sob-demanda.md) |
| Saldo em centavos (ADR 0002) | `balanceCents` inteiro | Resolvido pela [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md) |
| Editar ou excluir conta | `PUT` e `DELETE /api/v1/accounts/{id}` | Resolvido pela [ADR 0015](../decisions/0015-edicao-e-exclusao-de-contas.md). A exclusão exige saldo zero e nenhum lançamento; não há arquivamento. A tela de contas oferece as duas ações |

### Transações

| Contrato do frontend | API atual | Lacuna |
|---|---|---|
| Filtros por tipo, conta, categoria e busca textual | `type`, `accountId`, `categoryId` e `q` | Resolvido. A busca não ignora acentos |
| Paginação | `page` e `size` (até 100) | Resolvido |
| Totais de entradas e saídas do filtro | `totalElements`, `revenueCents` e `expenseCents` | Resolvido |
| `paidAt` como data local (`YYYY-MM-DD`) | `paidAt` como data e hora local (`YYYY-MM-DDTHH:mm`) e `timeZone` | Resolvido pela [ADR 0011](../decisions/0011-data-hora-local-com-fuso.md): o formulário pede data e hora e envia o fuso do navegador |
| `amountCents` inteiro | `amountCents` inteiro | Resolvido pela [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md) |

### Painel (visão geral)

Resolvido pela [ADR 0013](../decisions/0013-resumos-calculados-sob-demanda.md): `GET /api/v1/summary/monthly` traz os totais do mês e do anterior, as despesas por categoria e a variação de cada conta; `GET /api/v1/summary/balance-history` traz o saldo total no fim de cada mês do ano ([resumos do painel](../flows/dashboard-summary.md)). A taxa de poupança é calculada no frontend. O saldo inicial só entra no histórico a partir da data de abertura da conta ([ADR 0014](../decisions/0014-saldo-inicial-e-data-de-abertura.md)).

### Usuário

Resolvido: `GET /api/v1/users/me` devolve `id`, `name` e `email`, e o espaço autenticado mostra o nome de quem entrou.

## Rotas propostas

Nenhuma. As rotas que faltavam existem.

## Lacunas no modelo

1. ~~**Categorias globais e criadas por texto.**~~ Resolvido pela [ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md).
2. ~~**Tipo de conta.**~~ Resolvido pela [ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md): a conta é um local de dinheiro (`CASH` ou `BANK`), com nome livre e instituição opcional; nome e instituição não se repetem por usuário. O frontend usa `CASH`/`BANK`.
3. ~~**Representação monetária na API.**~~ Resolvido pela [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md): todo valor trafega como centavos inteiros, e decimais respondem `400`.
4. ~~**Fuso horário fixo.**~~ Resolvido pela [ADR 0011](../decisions/0011-data-hora-local-com-fuso.md): movimentações e transferências guardam a data e hora local e o fuso IANA de quem registrou, e a regra de não futura compara instantes.
5. ~~**Transferências entre contas.**~~ Resolvido: a tela de contas lista, registra e exclui transferências e mostra o total em espécie e em bancos ([ADR 0007](../decisions/0007-transferencias-entre-locais.md), [ADR 0016](../decisions/0016-frontend-ligado-a-api.md)).

## Ordem sugerida

1. ~~Decidir o modelo de categorias, criar as rotas e trocar `categoryLabel` por `categoryId`.~~ Feito ([ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md)).
2. ~~Ajustar o tipo de conta e passar o JSON para centavos inteiros.~~ Feito ([ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md) e [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md)). Data e hora local com fuso também feito ([ADR 0011](../decisions/0011-data-hora-local-com-fuso.md)).
3. ~~Ampliar o `GET /api/v1/transactions` com filtros, paginação e totais.~~ Feito; depois a rota deu lugar a `GET /api/v1/movements` ([ADR 0023](../decisions/0023-remocao-da-listagem-de-transacoes.md)).
4. ~~Criar as rotas de resumo.~~ Feito ([ADR 0013](../decisions/0013-resumos-calculados-sob-demanda.md)).
5. ~~No frontend, substituir os dados de exemplo pelas rotas.~~ Feito ([ADR 0016](../decisions/0016-frontend-ligado-a-api.md)). Em vez de um adaptador, o contrato das telas passou a ser o da API.
6. ~~Mostrar as transferências e o resumo por tipo de local na tela de contas.~~ Feito.
