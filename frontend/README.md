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

Após entrar, o espaço financeiro apresenta abas para **Visão geral**,
**Movimentações** e **Carteiras**. A visão geral resume saldos e movimentações do
mês atual; a aba de movimentações permite filtrar o período; a aba de carteiras
lista e cadastra dinheiro físico e contas bancárias em `GET /api/v1/accounts` e
`POST /api/v1/accounts`. O access token JWT é mantido somente em memória; o refresh
token não fica acessível ao JavaScript. Para dados fictícios, siga as instruções
de ativação explícita do perfil `demo` no [README raiz](../README.md).

Na aba **Movimentações** também é possível cadastrar, editar e excluir registros.
O cadastro permite escolher carteira, tipo, valor, data e categoria; categorias
novas são criadas automaticamente quando ainda não existem. A exclusão pede
confirmação e é permanente.

## Verificação

```bash
npm run typecheck
npm test -- --run
npm run build
```

## Estrutura

- `src/features/auth/`: autenticação, contexto JWT e página pública de entrada/cadastro.
- `src/features/overview/`: resumo financeiro da visão geral.
- `src/features/transactions/`: consulta, filtros, gráfico e lista de movimentações.
- `src/features/accounts/`: consulta, exibição e cadastro de carteiras.
- `src/features/workspace/`: shell autenticado e navegação semântica por abas.
- `src/shared/`: utilitários e tratamento compartilhado de erros da API.
- `src/pages/`: composição do fluxo público e autenticado.
- `src/index.css`: tema Tailwind e estilos globais.

A home permite cadastrar usuário pela API; o endpoint cria também a carteira
“Principal” com saldo zero. Depois do cadastro, entre com e-mail e senha para
consultar e cadastrar os locais onde mantém dinheiro.