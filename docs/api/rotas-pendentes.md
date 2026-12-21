# Rotas e dados pendentes para o frontend

- Status: proposta (ainda não é decisão; pode mudar na implementação)

O frontend define o próprio contrato de dados em `frontend/src/features/finance/model.ts` e, por enquanto, usa dados de exemplo (`frontend/src/features/finance/sampleData.ts`), guardados em memória por `FinanceDataContext`. O login e o cadastro usam a API de verdade; as telas de visão geral, transações e contas ainda não leem nem gravam dados nela.

Esta página compara esse contrato com o que a API oferece hoje (`AccountController`, `CategoryController`, `TransactionController`, `TransferController` e seus DTOs) e lista o que falta para trocar os dados de exemplo por dados reais. Os clientes HTTP em `frontend/src/features/accounts/api/` e `frontend/src/features/transactions/api/` já falam com as rotas atuais e podem servir de base para um adaptador para o contrato do frontend.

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
| `GET /api/v1/transactions` | Transações em páginas, mais recentes primeiro, com filtros `from`, `to`, `type`, `accountId`, `categoryId` e `q`, `page` e `size`; a resposta traz os totais e as somas de entradas e saídas do filtro ([entidade Transaction](../Entities/Transaction.md#consulta-pela-api), [ADR 0012](../decisions/0012-listagem-paginada-de-movimentacoes.md)) |
| `POST /api/v1/transactions` | Cria uma transação; a categoria é informada por `categoryId` |
| `PUT /api/v1/transactions/{id}` | Edita uma transação e reajusta os saldos |
| `DELETE /api/v1/transactions/{id}` | Exclui permanentemente uma transação e reverte o saldo ([ADR 0006](../decisions/0006-exclusao-de-movimentacoes.md)) |
| `GET /api/v1/summary/monthly?month=YYYY-MM` | Totais do mês e do anterior, despesas por categoria e variação de cada conta ([ADR 0013](../decisions/0013-resumos-calculados-sob-demanda.md)) |
| `GET /api/v1/summary/balance-history?year=YYYY&timeZone=…` | Saldo total no fim de cada mês do ano |

## Dados que o frontend precisa e a API não fornece

### Categorias

Resolvido pela [ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md): a API lista, cria e exclui categorias, cada uma com `appliesTo`, e as transações usam `categoryId`. A cor continua sendo resolvida no frontend. O contrato do frontend (`Category`) ainda não tem os campos `description` e `custom` (este diz quais categorias o usuário pode excluir); eles entram junto com o adaptador.

### Contas

| Contrato do frontend | API atual | Lacuna |
|---|---|---|
| `kind`: `CHECKING`, `SAVINGS` ou `CASH` (corrente, poupança, dinheiro) | `type`: `CASH` ou `BANK` | Decidido pela [ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md): a API mantém `CASH`/`BANK`, e o contrato do frontend é que muda, ao ligar as telas à API |
| Variação de cada conta no mês | Só o saldo atual | Exige um resumo por conta, ou o saldo no início do mês |
| Saldo em centavos (ADR 0002) | `balanceCents` inteiro | Resolvido pela [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md) |
| Editar ou excluir conta | `PUT` e `DELETE /api/v1/accounts/{id}` | Resolvido pela [ADR 0015](../decisions/0015-edicao-e-exclusao-de-contas.md). A exclusão exige saldo zero e nenhum lançamento; não há arquivamento. O frontend ainda não oferece essas ações |

### Transações

| Contrato do frontend | API atual | Lacuna |
|---|---|---|
| Filtros por tipo, conta, categoria e busca textual | `type`, `accountId`, `categoryId` e `q` | Resolvido. A busca não ignora acentos |
| Paginação | `page` e `size` (até 100) | Resolvido |
| Totais de entradas e saídas do filtro | `totalElements`, `revenueCents` e `expenseCents` | Resolvido |
| `paidAt` como data local (`YYYY-MM-DD`) | `paidAt` como data e hora local (`YYYY-MM-DDTHH:mm`) e `timeZone` | Decidido pela [ADR 0011](../decisions/0011-data-hora-local-com-fuso.md): o contrato do frontend deve passar a guardar a hora e o fuso |
| `amountCents` inteiro | `amountCents` inteiro | Resolvido pela [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md) |

### Painel (visão geral)

Resolvido pela [ADR 0013](../decisions/0013-resumos-calculados-sob-demanda.md): `GET /api/v1/summary/monthly` traz os totais do mês e do anterior, as despesas por categoria e a variação de cada conta; `GET /api/v1/summary/balance-history` traz o saldo total no fim de cada mês do ano ([resumos do painel](../flows/dashboard-summary.md)). A taxa de poupança é calculada no frontend. O saldo inicial só entra no histórico a partir da data de abertura da conta ([ADR 0014](../decisions/0014-saldo-inicial-e-data-de-abertura.md)).

### Usuário

Resolvido: `GET /api/v1/users/me` devolve `id`, `name` e `email`, e o frontend tem o cliente `fetchCurrentUser`. Nenhuma tela mostra o nome ainda.

## Rotas propostas

| Método e rota | Resposta ou efeito |
|---|---|
| Nenhuma no momento | As rotas que faltavam para o contrato do frontend existem |

## Lacunas no modelo

1. ~~**Categorias globais e criadas por texto.**~~ Resolvido pela [ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md).
2. ~~**Tipo de conta.**~~ Resolvido pela [ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md): a conta é um local de dinheiro (`CASH` ou `BANK`), com nome livre e instituição opcional; nome e instituição não se repetem por usuário. O `AccountKind` do frontend deve passar a usar `CASH`/`BANK`.
3. ~~**Representação monetária na API.**~~ Resolvido pela [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md): todo valor trafega como centavos inteiros, e decimais respondem `400`.
4. ~~**Fuso horário fixo.**~~ Resolvido pela [ADR 0011](../decisions/0011-data-hora-local-com-fuso.md): movimentações e transferências guardam a data e hora local e o fuso IANA de quem registrou, e a regra de não futura compara instantes.
5. **Transferências entre contas.** A API já tem `GET`, `POST` e `DELETE /api/v1/transfers` ([ADR 0007](../decisions/0007-transferencias-entre-locais.md)), e o frontend já tem o cliente e os componentes em `src/features/transfers/`, mas eles ainda não aparecem nas telas: o contrato de `features/finance` não tem transferências, e os dados de exemplo continuam representando a reserva como conta própria. Na integração, o contrato do frontend deve adotar `CASH`/`BANK` (item 2), que é o que a transferência e o resumo por tipo de local usam.

## Ordem sugerida

1. ~~Decidir o modelo de categorias, criar as rotas e trocar `categoryLabel` por `categoryId`.~~ Feito ([ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md)).
2. ~~Ajustar o tipo de conta e passar o JSON para centavos inteiros.~~ Feito ([ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md) e [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md)). Data e hora local com fuso também feito ([ADR 0011](../decisions/0011-data-hora-local-com-fuso.md)).
3. ~~Ampliar o `GET /api/v1/transactions` com filtros, paginação e totais.~~ Feito.
4. ~~Criar as rotas de resumo.~~ Feito ([ADR 0013](../decisions/0013-resumos-calculados-sob-demanda.md)).
5. No frontend, substituir os dados de exemplo por um adaptador das rotas, mantendo a interface de `FinanceDataContext`. O contrato de `features/finance/model.ts` deve adotar o que já foi decidido: `CASH`/`BANK` no lugar de `AccountKind` (ADR 0009), `description` e `custom` nas categorias (ADR 0008), `paidAt` com hora mais `timeZone` (ADR 0011) e `openedOn` nas contas, pedido no formulário de cadastro (ADR 0014).
6. Incluir as transferências no contrato de `FinanceDataContext` e mostrar `src/features/transfers/` e o resumo por tipo de local na tela de contas.
