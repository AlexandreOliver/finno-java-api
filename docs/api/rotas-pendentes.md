# Rotas e dados pendentes para o frontend

- Status: proposta (ainda não é decisão; pode mudar na implementação)

O frontend define o próprio contrato de dados em `frontend/src/features/finance/model.ts` e, por enquanto, usa dados de exemplo (`frontend/src/features/finance/sampleData.ts`), guardados em memória por `FinanceDataContext`. O login e o cadastro usam a API de verdade; as telas de visão geral, transações e contas ainda não leem nem gravam dados nela.

Esta página compara esse contrato com o que a API oferece hoje (`AccountController`, `CategoryController`, `TransactionController`, `TransferController` e seus DTOs) e lista o que falta para trocar os dados de exemplo por dados reais. Os clientes HTTP em `frontend/src/features/accounts/api/` e `frontend/src/features/transactions/api/` já falam com as rotas atuais e podem servir de base para um adaptador para o contrato do frontend.

## O que a API oferece hoje

| Rota | Resumo |
|---|---|
| `GET /api/v1/accounts` | Contas do usuário, em ordem de criação: `id`, `label`, `type` (`CASH` ou `BANK`), `institutionName`, `balanceCents` (inteiro em centavos) |
| `POST /api/v1/accounts` | Cria uma conta com `label`, `type`, `institutionName` e `openingBalanceCents` |
| `GET /api/v1/categories` | Categorias do sistema e do usuário: `id`, `label`, `description`, `appliesTo`, `custom` ([ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md)) |
| `POST /api/v1/categories` | Cria uma categoria do usuário com `label`, `description` e `appliesTo`; nome repetido responde `409` |
| `DELETE /api/v1/categories/{id}` | Exclui uma categoria do usuário sem uso |
| `GET /api/v1/transactions?from&to` | Todas as transações do período, mais recentes primeiro, sem paginação |
| `POST /api/v1/transactions` | Cria uma transação; a categoria é informada por `categoryId` |
| `PUT /api/v1/transactions/{id}` | Edita uma transação e reajusta os saldos |
| `DELETE /api/v1/transactions/{id}` | Exclui permanentemente uma transação e reverte o saldo ([ADR 0006](../decisions/0006-exclusao-de-movimentacoes.md)) |

## Dados que o frontend precisa e a API não fornece

### Categorias

Resolvido pela [ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md): a API lista, cria e exclui categorias, cada uma com `appliesTo`, e as transações usam `categoryId`. A cor continua sendo resolvida no frontend. O contrato do frontend (`Category`) ainda não tem os campos `description` e `custom` (este diz quais categorias o usuário pode excluir); eles entram junto com o adaptador.

### Contas

| Contrato do frontend | API atual | Lacuna |
|---|---|---|
| `kind`: `CHECKING`, `SAVINGS` ou `CASH` (corrente, poupança, dinheiro) | `type`: `CASH` ou `BANK` | Decidido pela [ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md): a API mantém `CASH`/`BANK`, e o contrato do frontend é que muda, ao ligar as telas à API |
| Variação de cada conta no mês | Só o saldo atual | Exige um resumo por conta, ou o saldo no início do mês |
| Saldo em centavos (ADR 0002) | `balanceCents` inteiro | Resolvido pela [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md) |
| Editar ou arquivar conta | Não existe | Não há `PUT` nem `DELETE` de conta. O frontend também ainda não oferece essas ações |

### Transações

| Contrato do frontend | API atual | Lacuna |
|---|---|---|
| Filtros por tipo, conta, categoria e busca textual | Só `from` e `to` | O frontend teria de baixar o período inteiro e filtrar localmente |
| Paginação | Devolve a lista inteira | Pode ficar pesado com o histórico crescendo |
| Totais de entradas e saídas do filtro | Não existe | O cabeçalho da tela mostra esses totais; com paginação, o frontend não consegue calculá-los |
| `paidAt` como data local (`YYYY-MM-DD`) | `paidAt` como data e hora local (`YYYY-MM-DDTHH:mm`) e `timeZone` | Decidido pela [ADR 0011](../decisions/0011-data-hora-local-com-fuso.md): o contrato do frontend deve passar a guardar a hora e o fuso |
| `amountCents` inteiro | `amountCents` inteiro | Resolvido pela [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md) |

### Painel (visão geral)

| Dado exibido | API atual | Lacuna |
|---|---|---|
| Receitas, despesas, resultado e taxa de poupança do mês | Não existe | Pode ser calculado com as transações do mês |
| Totais do mês anterior, para as variações | Não existe | Exige uma segunda consulta, ou uma rota de resumo |
| Despesas por categoria no mês | Não existe | Pode ser calculado com as transações do mês |
| Saldo total no fim de cada mês do ano | Não existe | Não é viável calcular no frontend sem baixar um ano de transações |

### Usuário

O frontend não sabe o nome de quem está logado: não existe `GET /api/v1/users/me`. Hoje nenhuma tela mostra o nome, mas a rota ajuda a restaurar a sessão depois do refresh.

## Rotas propostas

| Método e rota | Resposta ou efeito |
|---|---|
| `GET /api/v1/transactions` (ampliada) | Novos parâmetros `type`, `accountId`, `categoryId`, `q`, `page` e `size`. A resposta inclui o total de elementos e as somas de entradas e saídas do filtro |
| `GET /api/v1/summary/monthly?month=YYYY-MM` | Totais do mês e do mês anterior, despesas por categoria e variação de cada conta |
| `GET /api/v1/summary/balance-history?year=YYYY` | Saldo total no fim de cada mês. Pode ser calculado de trás para frente: saldo atual menos as transações posteriores |
| `GET /api/v1/users/me` | Nome e e-mail do usuário autenticado |

## Lacunas no modelo

1. ~~**Categorias globais e criadas por texto.**~~ Resolvido pela [ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md).
2. ~~**Tipo de conta.**~~ Resolvido pela [ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md): a conta é um local de dinheiro (`CASH` ou `BANK`), com nome livre e instituição opcional; nome e instituição não se repetem por usuário. O `AccountKind` do frontend deve passar a usar `CASH`/`BANK`.
3. ~~**Representação monetária na API.**~~ Resolvido pela [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md): todo valor trafega como centavos inteiros, e decimais respondem `400`.
4. ~~**Fuso horário fixo.**~~ Resolvido pela [ADR 0011](../decisions/0011-data-hora-local-com-fuso.md): movimentações e transferências guardam a data e hora local e o fuso IANA de quem registrou, e a regra de não futura compara instantes.
5. **Transferências entre contas.** A API já tem `GET`, `POST` e `DELETE /api/v1/transfers` ([ADR 0007](../decisions/0007-transferencias-entre-locais.md)), e o frontend já tem o cliente e os componentes em `src/features/transfers/`, mas eles ainda não aparecem nas telas: o contrato de `features/finance` não tem transferências, e os dados de exemplo continuam representando a reserva como conta própria. Na integração, o contrato do frontend deve adotar `CASH`/`BANK` (item 2), que é o que a transferência e o resumo por tipo de local usam.

## Ordem sugerida

1. ~~Decidir o modelo de categorias, criar as rotas e trocar `categoryLabel` por `categoryId`.~~ Feito ([ADR 0008](../decisions/0008-categorias-do-sistema-e-do-usuario.md)).
2. ~~Ajustar o tipo de conta e passar o JSON para centavos inteiros.~~ Feito ([ADR 0009](../decisions/0009-contas-como-locais-de-dinheiro.md) e [ADR 0010](../decisions/0010-valores-em-centavos-na-api.md)). Data e hora local com fuso também feito ([ADR 0011](../decisions/0011-data-hora-local-com-fuso.md)).
3. Ampliar o `GET /api/v1/transactions` com filtros, paginação e totais.
4. Criar as rotas de resumo.
5. No frontend, substituir os dados de exemplo por um adaptador das rotas, mantendo a interface de `FinanceDataContext`. O contrato de `features/finance/model.ts` deve adotar o que já foi decidido: `CASH`/`BANK` no lugar de `AccountKind` (ADR 0009), `description` e `custom` nas categorias (ADR 0008) e `paidAt` com hora mais `timeZone` (ADR 0011).
6. Incluir as transferências no contrato de `FinanceDataContext` e mostrar `src/features/transfers/` e o resumo por tipo de local na tela de contas.
