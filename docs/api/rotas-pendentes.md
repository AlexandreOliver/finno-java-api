# Rotas e dados pendentes para o frontend

- Status: proposta (ainda não é decisão; pode mudar na implementação)

O frontend define o próprio contrato de dados em `frontend/src/features/finance/model.ts` e, por enquanto, usa dados de exemplo (`frontend/src/features/finance/sampleData.ts`), guardados em memória por `FinanceDataContext`. O login e o cadastro usam a API de verdade; as telas de visão geral, transações e contas ainda não leem nem gravam dados nela.

Esta página compara esse contrato com o que a API oferece hoje (`AccountController`, `TransactionController` e seus DTOs) e lista o que falta para trocar os dados de exemplo por dados reais. Os clientes HTTP em `frontend/src/features/accounts/api/` e `frontend/src/features/transactions/api/` já falam com as rotas atuais e podem servir de base para um adaptador para o contrato do frontend.

## O que a API oferece hoje

| Rota | Resumo |
|---|---|
| `GET /api/v1/accounts` | Contas do usuário, em ordem de criação: `id`, `label`, `type` (`CASH` ou `BANK`), `institutionName`, `balance` (decimal em reais) |
| `POST /api/v1/accounts` | Cria uma conta com `label`, `type`, `institutionName` e `openingBalance` |
| `GET /api/v1/transactions?from&to` | Todas as transações do período, mais recentes primeiro, sem paginação |
| `POST /api/v1/transactions` | Cria uma transação; a categoria é informada por texto (`categoryLabel`) |
| `PUT /api/v1/transactions/{id}` | Edita uma transação e reajusta os saldos |
| `DELETE /api/v1/transactions/{id}` | Exclui permanentemente uma transação e reverte o saldo ([ADR 0006](../decisions/0006-exclusao-de-movimentacoes.md)) |

## Dados que o frontend precisa e a API não fornece

### Categorias

| Contrato do frontend | API atual | Lacuna |
|---|---|---|
| Lista de categorias com `id` e `label` | Não existe `GET /api/v1/categories` | Não dá para montar o select nem o filtro de categoria |
| `appliesTo`: se a categoria é de receita ou despesa | Não existe | O formulário não consegue mostrar só as categorias que fazem sentido para o tipo escolhido |
| `color` | Não existe | Pode ser resolvida no frontend; não precisa de rota |
| Categoria escolhida por `categoryId` | `POST` e `PUT` recebem `categoryLabel` e criam a categoria se ela não existir | Erros de digitação viram categorias novas, como "Mercado" e "mercado " |

Além disso, `categories` não tem dono: `findOrCreateCategory` busca pelo rótulo em uma tabela compartilhada por todos os usuários. Uma categoria criada por um usuário passa a existir para todos.

### Contas

| Contrato do frontend | API atual | Lacuna |
|---|---|---|
| `kind`: `CHECKING`, `SAVINGS` ou `CASH` (corrente, poupança, dinheiro) | `type`: `CASH` ou `BANK` | Não distingue conta corrente de poupança |
| Variação de cada conta no mês | Só o saldo atual | Exige um resumo por conta, ou o saldo no início do mês |
| Saldo em centavos (ADR 0002) | `balance` em reais, como número decimal no JSON | O frontend precisa converter, e números decimais em JSON podem perder precisão |
| Editar ou arquivar conta | Não existe | Não há `PUT` nem `DELETE` de conta. O frontend também ainda não oferece essas ações |

### Transações

| Contrato do frontend | API atual | Lacuna |
|---|---|---|
| Filtros por tipo, conta, categoria e busca textual | Só `from` e `to` | O frontend teria de baixar o período inteiro e filtrar localmente |
| Paginação | Devolve a lista inteira | Pode ficar pesado com o histórico crescendo |
| Totais de entradas e saídas do filtro | Não existe | O cabeçalho da tela mostra esses totais; com paginação, o frontend não consegue calculá-los |
| `paidAt` como data local (`YYYY-MM-DD`) | O `POST` recebe `LocalDate`, mas a resposta devolve um `Instant` no início do dia em `America/Sao_Paulo` | Um navegador em outro fuso pode exibir o dia anterior |
| `amountCents` inteiro | `amount` em reais, como número decimal | Mesma questão de precisão das contas |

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
| `GET /api/v1/categories` | Categorias disponíveis para o usuário: `id`, `label`, `appliesTo` |
| `POST /api/v1/categories` | Cria uma categoria do usuário. Só é necessária se as categorias forem por usuário |
| `GET /api/v1/transactions` (ampliada) | Novos parâmetros `type`, `accountId`, `categoryId`, `q`, `page` e `size`. A resposta inclui o total de elementos e as somas de entradas e saídas do filtro |
| `POST` e `PUT /api/v1/transactions` (alteradas) | Recebem `categoryId` no lugar de `categoryLabel` |
| `GET /api/v1/summary/monthly?month=YYYY-MM` | Totais do mês e do mês anterior, despesas por categoria e variação de cada conta |
| `GET /api/v1/summary/balance-history?year=YYYY` | Saldo total no fim de cada mês. Pode ser calculado de trás para frente: saldo atual menos as transações posteriores |
| `GET /api/v1/users/me` | Nome e e-mail do usuário autenticado |

## Lacunas no modelo

1. **Categorias globais e criadas por texto.** É preciso decidir entre:
   - categorias globais, carregadas por uma migração com dados iniciais, sem criação implícita;
   - ou categorias por usuário, com `owner_id`, CRUD próprio e isolamento entre usuários.

   Nos dois casos, `appliesTo` precisa virar coluna.
2. **Tipo de conta.** `account_type` aceita só `CASH` e `BANK`. Para o contrato do frontend, ele precisa distinguir corrente de poupança, por exemplo com `CHECKING` e `SAVINGS` no lugar de `BANK`.
3. **Representação monetária na API.** As entidades guardam centavos, mas os DTOs expõem `BigDecimal` em reais. Vale decidir se o JSON usa centavos inteiros ou valores decimais como texto, e registrar isso junto da ADR 0002.
4. **Fuso horário fixo.** `TransactionService` usa `America/Sao_Paulo` para converter datas e validar a regra de data não futura. Isso precisa virar decisão explícita: ou guardar a data local (`LocalDate`), ou receber o fuso do usuário.
5. **Transferências entre contas.** A API já tem `GET`, `POST` e `DELETE /api/v1/transfers` ([ADR 0007](../decisions/0007-transferencias-entre-locais.md)), e o frontend já tem o cliente e os componentes em `src/features/transfers/`, mas eles ainda não aparecem nas telas: o contrato de `features/finance` não tem transferências, e os dados de exemplo continuam representando a reserva como conta própria. A integração depende do item 2, porque a transferência usa os tipos `CASH`/`BANK` da API, e o contrato do frontend usa `CHECKING`, `SAVINGS` e `CASH`.

## Ordem sugerida

1. Decidir o modelo de categorias, criar a migração e o `GET /api/v1/categories`, e trocar `categoryLabel` por `categoryId`.
2. Ajustar o tipo de conta e decidir a representação monetária no JSON.
3. Ampliar o `GET /api/v1/transactions` com filtros, paginação e totais.
4. Criar as rotas de resumo.
5. No frontend, substituir os dados de exemplo por um adaptador das rotas, mantendo a interface de `FinanceDataContext`.
6. Incluir as transferências no contrato de `FinanceDataContext` e mostrar `src/features/transfers/` e o resumo por tipo de local na tela de contas.
