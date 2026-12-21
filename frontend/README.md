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
**Transações** e **Contas**. Essas telas ainda **não usam os dados da API**:
elas seguem um contrato de dados próprio (`src/features/finance/model.ts`) e
começam com dados de exemplo (`src/features/finance/sampleData.ts`), guardados em
memória por `FinanceDataContext`. Cadastrar, editar ou excluir transações e criar
contas altera só esse estado local, que volta ao início ao sair ou recarregar.
O que falta na API para cobrir esse contrato está em
[rotas e dados pendentes](../docs/api/rotas-pendentes.md).

- **Visão geral:** indicadores do mês com variação contra o mês anterior, saldo
  acumulado no ano, despesas por categoria, contas e últimas transações.
- **Transações:** busca e filtros por tipo, conta e categoria; cadastro e edição
  com validação (valor positivo, data não futura); exclusão com confirmação.
- **Contas:** saldo, tipo, instituição e variação no mês de cada conta, e cadastro
  de novas contas com saldo inicial.

**Transferências entre contas** (saque, depósito, envio entre bancos) já existem
na API (`/api/v1/transfers`) e têm cliente e componentes prontos em
`src/features/transfers/` (`TransferForm`, `TransferList`) e
`src/features/accounts/components/BalanceSummary.tsx` (total e subtotais "Em
espécie" e "Em bancos"). Eles **ainda não aparecem nas telas**: entram na seção
Contas quando ela passar a usar a API. A transferência não é receita nem despesa e
não muda o total; a regra está na
[ADR 0007](../docs/decisions/0007-transferencias-entre-locais.md).

## Verificação

```bash
npm run typecheck
npm test -- --run
npm run build
```

## Estrutura

- `src/features/auth/`: cliente da API de autenticação, contexto JWT, formulário e página de login.
- `src/features/finance/`: contrato de dados da interface, dados de exemplo, cálculos e a fonte de dados (`FinanceDataContext`).
- `src/features/overview/`: visão geral e seus painéis.
- `src/features/transactions/`: tabela, filtros e formulário de transações. `api/` e `model/` guardam o cliente das rotas atuais, ainda sem uso na interface.
- `src/features/accounts/`: lista e cadastro de contas. `api/` e `model/` guardam o cliente das rotas atuais, e `components/BalanceSummary.tsx` o resumo por tipo de local, ainda sem uso na interface.
- `src/features/transfers/`: cliente de `/api/v1/transfers`, formulário e lista de transferências, ainda sem uso na interface.
- `src/features/workspace/`: shell autenticado com navegação lateral.
- `src/shared/`: formatação, componentes e tratamento de erros compartilhados.
- `src/pages/`: escolha entre login e espaço autenticado.
- `src/index.css`: tema escuro do Tailwind e estilos globais.
