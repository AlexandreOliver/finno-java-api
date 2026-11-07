# Finno Frontend

Interface web do Finno, um gerenciador de finanças pessoais construído com React, TypeScript, Vite e Tailwind CSS.

## Desenvolvimento

```bash
npm ci
npm run dev
```

O Vite inicia a aplicação em `http://localhost:3000`.

## Verificação

```bash
npm run typecheck
npm test -- --run
npm run build
```

## Estrutura

- `src/pages/`: páginas da aplicação.
- `src/components/`: componentes organizados por contexto.
- `src/index.css`: tema Tailwind e estilos globais.

A home atual contém uma interface demonstrativa de login/cadastro e prévias fictícias do painel. A autenticação ainda não está conectada à API.