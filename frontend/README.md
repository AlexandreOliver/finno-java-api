# Finno Frontend

Interface web do Finno, um gerenciador de finanças pessoais construído com React, TypeScript, Vite e Tailwind CSS.

## Desenvolvimento

```bash
npm ci
npm run dev
```

O Vite inicia a aplicação em `http://localhost:3000`.

O formulário de cadastro envia nome, e-mail e senha para `POST /api/v1/auth/register`.
Durante o desenvolvimento, o Vite encaminha `/api` para `http://localhost:8080`;
inicie a API separadamente conforme as instruções do README da raiz. Em outra
implantação, prefira servir frontend e API pela mesma origem com um proxy reverso.
Também é possível definir `VITE_API_BASE_URL` e configurar `FRONTEND_ORIGIN` na API
para habilitar CORS com credenciais; o fluxo de refresh usa o cookie `HttpOnly`
com `SameSite=Strict`, então a origem da API e do frontend deve ser same-site.

O login e o cadastro usam a API (`/api/v1/auth/*`). O access token JWT é mantido
somente em memória; o refresh token não fica acessível ao JavaScript.

Depois de entrar, o espaço financeiro tem três seções: **Visão geral**,
**Transações** e **Contas**. Todas leem e gravam pela API autenticada; não há
dados de exemplo. Como os dados são carregados e atualizados está na
[ADR 0016](../docs/decisions/0016-frontend-ligado-a-api.md).

- **Visão geral:** indicadores do mês (saldo total, receitas, despesas,
  resultado e taxa de poupança) com variação contra o mês anterior, saldo
  acumulado no ano, despesas por categoria, variação de cada conta no mês e as
  cinco últimas transações. Os números vêm de `/api/v1/summary/*`.
- **Transações:** busca na descrição e filtros por tipo, conta e categoria,
  aplicados pela API, com páginas de 20 itens e totais do filtro inteiro.
  Cadastro e edição com data e hora (valor positivo, momento não futuro; a
  edição mantém o fuso original) e exclusão com confirmação.
- **Contas:** total e subtotais em espécie e em bancos; para cada conta, saldo,
  tipo, instituição, data e saldo de abertura e variação no mês. Cadastro
  (`Banco` ou `Espécie`, saldo inicial e data de abertura), edição de nome,
  instituição, saldo inicial e data, e exclusão com confirmação, que a API só
  aceita com saldo zero e sem lançamentos. Na mesma tela ficam as
  **transferências** entre contas: lista, registro e exclusão. Uma transferência
  não é receita nem despesa e não muda o total
  ([ADR 0007](../docs/decisions/0007-transferencias-entre-locais.md)).

O topo do espaço mostra o nome de quem entrou (`/api/v1/users/me`) e o saldo
total. Cada bloco tem o próprio estado de carregamento e de erro, com o botão
"Tentar de novo".

## Verificação

```bash
npm run typecheck
npm test -- --run
npm run build
```

## Estrutura

- `src/features/auth/`: cliente da API de autenticação e de `/users/me`, contexto JWT, formulário e página de login.
- `src/features/finance/`: tipos usados pelas telas (reexportados dos clientes HTTP), cores das categorias, cálculos de apoio e `FinanceDataContext`, que guarda contas e categorias e executa as gravações.
- `src/features/overview/`: cliente dos resumos (`api/summaryApi.ts`), visão geral e seus painéis.
- `src/features/transactions/`: cliente de `/api/v1/transactions`, tabela, filtros e formulário de transações.
- `src/features/accounts/`: cliente de `/api/v1/accounts`, tela de contas, formulário de cadastro e edição e resumo por tipo de local.
- `src/features/categories/`: cliente de `/api/v1/categories`.
- `src/features/transfers/`: cliente de `/api/v1/transfers`, formulário e lista de transferências, usados na tela de contas.
- `src/features/workspace/`: shell autenticado com navegação lateral, carregamento inicial e escolha da seção.
- `src/shared/`: formatação, datas, `useAsync`, avisos de carregamento e erro e tratamento de erros da API.
- `src/pages/`: escolha entre login e espaço autenticado.
- `src/index.css`: tema escuro do Tailwind e estilos globais.

Os testes de tela (`src/App.test.jsx`) usam uma API falsa em memória; os
clientes HTTP têm testes próprios ao lado de cada um.
