# Rotas pendentes para o frontend

- Status: proposta (ainda não é decisão; pode mudar na implementação)

Hoje a API expõe apenas a autenticação (`POST /api/v1/auth/register`, `/login`, `/refresh` e `/logout`; veja o [fluxo de autenticação](../flows/authentication.md)). O frontend já tem as telas de visão geral e de transações, mas roda em modo demonstração, com dados fictícios em `frontend/src/data/sampleData.ts`. Esta página lista as rotas e os ajustes de modelo necessários para que essas telas usem dados reais.

Os valores monetários seguem a [ADR 0002](../decisions/0002-money-value-objects.md) (inteiros em centavos) e as transações seguem a [ADR 0003](../decisions/0003-expenses-and-revenues.md) (tipo `ENTRADA` ou `SAIDA`, valor positivo, `paidAt` não futuro). Os tipos correspondentes no frontend estão em `frontend/src/types/finance.ts`.

## Rotas essenciais

Sem elas, as telas não funcionam.

| Método e rota | Resposta ou efeito | Uso no frontend |
|---|---|---|
| `GET /api/v1/accounts` | Contas do usuário: `id`, `label`, `balance` (centavos) | Painel de contas, saldo total, filtro e seleção de conta |
| `GET /api/v1/categories` | Categorias disponíveis: `id`, `label` | Despesas por categoria, filtro e seleção de categoria |
| `GET /api/v1/transactions` | Página de transações, da mais recente para a mais antiga | Tabela de transações e últimas transações |
| `POST /api/v1/transactions` | Cria uma transação e atualiza o saldo da conta; responde `201` | Formulário de nova transação |

### `GET /api/v1/transactions`

Parâmetros de consulta, todos opcionais:

| Parâmetro | Descrição |
|---|---|
| `from`, `to` | Intervalo de datas de `paidAt` |
| `type` | `ENTRADA` ou `SAIDA` |
| `accountId` | Restringe a uma conta |
| `categoryId` | Restringe a uma categoria |
| `q` | Busca na descrição |
| `page`, `size` | Paginação |

Além dos itens da página, a resposta deve trazer o total de elementos e as somas de entradas e saídas do filtro inteiro. A tela mostra esses totais no cabeçalho, e o frontend não consegue calculá-los quando a lista é paginada.

### `POST /api/v1/transactions`

Corpo: `description`, `type`, `amount` (centavos), `categoryId`, `accountId`, `paidAt`.

- O valor deve ser maior que zero, e `paidAt` não pode estar no futuro (ADR 0003).
- `accountId` e `categoryId` precisam pertencer ao usuário autenticado, ou estar disponíveis para ele.
- O `balance` da conta deve ser atualizado na mesma transação de banco que grava a movimentação: soma para `ENTRADA` e subtrai para `SAIDA`.

## Rotas de agregados

| Método e rota | Resposta |
|---|---|
| `GET /api/v1/summary/monthly?month=YYYY-MM` | Receitas, despesas, resultado e taxa de poupança do mês; os mesmos totais do mês anterior; despesas por categoria; variação de cada conta no mês |
| `GET /api/v1/summary/balance-history?year=YYYY` | Saldo total no fim de cada mês do ano |

Até essas rotas existirem, o frontend pode calcular o resumo do mês a partir das transações do mês, como já faz com os dados de exemplo (`frontend/src/lib/summary.ts`). O histórico anual não é viável dessa forma, porque exigiria baixar um ano inteiro de transações. Ele pode ser calculado no backend de trás para frente: o saldo atual menos as transações posteriores ao fim de cada mês.

## Rotas opcionais

- `GET /api/v1/users/me`: nome e e-mail do usuário autenticado. Útil para restaurar a sessão depois do refresh.
- `DELETE /api/v1/transactions/{id}`: faz parte do item do roadmap, mas o frontend ainda não usa. Depende da [política de exclusão](../decisions/inProgress/deletion-policy.md), ainda pendente. A exclusão precisa reverter o efeito no saldo da conta.

## Lacunas no modelo

1. **Categorias sem dono e tabela vazia.** `categories` não tem `owner_id` e não há dados iniciais, mas toda transação exige uma categoria. É preciso decidir entre:
   - categorias globais, carregadas por uma migração com dados iniciais;
   - ou categorias por usuário, o que exige `owner_id` e um CRUD de categorias.
2. **Conta sem tipo.** O frontend mostra o tipo da conta (corrente, poupança, dinheiro), mas `accounts` não tem essa coluna. É preciso adicioná-la ou retirar o tipo da interface.
3. **Cor da categoria.** Não existe no backend e não precisa existir: o frontend pode associar cores pelo `id` da categoria.
4. **Fuso horário.** `paidAt` é um `Instant`, mas o mês de referência e a regra de data não futura dependem do fuso do usuário. É preciso decidir entre guardar a data local (`LocalDate`) ou receber o fuso nas consultas e validações.
5. **Isolamento por usuário.** Todas as rotas filtram pelo usuário autenticado. Uma conta ou categoria de outro usuário responde `404`, para não revelar que o recurso existe.

## Ordem sugerida

1. Decidir sobre categorias, criar a migração correspondente e o `GET /api/v1/categories`.
2. `GET /api/v1/accounts`.
3. `GET` e `POST /api/v1/transactions`, com a atualização do saldo.
4. Rotas de agregados.

Concluídas as etapas 1 a 3, o frontend pode deixar o modo demonstração.
