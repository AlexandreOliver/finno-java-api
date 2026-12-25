# ADR 0024: Remoção das tabelas `legacy_transactions` e `legacy_transfers`

- Status: Adotada

## Contexto

A V7 ([ADR 0020](0020-livro-razao.md)) copiou receitas, despesas e transferências para o livro-razão e guardou as tabelas antigas como `legacy_transactions` e `legacy_transfers`, sem chaves estrangeiras, como caminho de volta enquanto a mudança era nova. Desde então:

- o livro-razão está em produção e as três telas leem dele ([ADRs 0021](0021-saldo-por-conta-e-lista-unificada.md), [0022](0022-tela-de-contas-e-painel-lateral.md) e [0023](0023-remocao-da-listagem-de-transacoes.md));
- nenhuma parte da aplicação lê ou grava as tabelas antigas, que ficaram paradas no estado de antes da V7.

Mantê-las ocupa espaço no plano gratuito da Neon e confunde quem lê o esquema, sem servir de volta real: qualquer gravação feita depois da V7 existe só no livro-razão.

## Decisão

- Antes de aplicar a remoção em produção, roda-se [`docs/sql/conferir-legacy.sql`](../sql/conferir-legacy.sql) no banco em uso. A consulta só lê e devolve cinco contagens:
  - `conta_com_saldo_diferente_do_livro`: contas cujo saldo guardado não é o saldo inicial mais as linhas. Deve ser 0.
  - `transacao_copia_alterada_depois` e `transferencia_copia_alterada_depois`: itens antigos cuja cópia no livro-razão tem outros dados.
  - `transacao_copia_excluida_depois` e `transferencia_copia_excluida_depois`: itens antigos que não estão mais no livro-razão.
  As quatro últimas só podem ser diferentes de 0 por edições e exclusões feitas pela aplicação depois da V7, e quem as fez consegue reconhecê-las.
- A V8 apaga as duas tabelas com `DROP TABLE`, sem `IF EXISTS`: se uma delas não existir, o esquema não é o esperado e a migração deve falhar.
- O teste de migração (`LedgerMigrationTest`) roda a própria consulta de conferência sobre dados copiados pela V7, com uma edição e uma exclusão posteriores, e confere que a V8 apaga as tabelas sem tocar no livro-razão.

## Alternativas descartadas

- **Manter as tabelas indefinidamente.** Não servem de volta, porque não recebem as gravações novas. Uma cópia do banco de antes da V7 já existe como *branch* na Neon ([ambientes e deploy](../deploy.md#antes-de-um-deploy-com-migração-que-mexe-em-dados)).
- **Conferir dentro da própria V8 e falhar se algo não bater.** As diferenças legítimas (itens editados ou excluídos depois da V7) fariam a migração falhar sem motivo. A conferência que depende de julgamento fica com uma pessoa, antes do deploy; a regra que não tem exceção, o saldo de cada conta bater com o livro-razão, já é garantida pelo código e foi verificada pela V7.

## Consequências

- Depois da V8, os dados de antes da V7 só existem no *branch* da Neon criado antes daquele deploy, enquanto ele não for apagado.
- O esquema fica só com as tabelas que a aplicação usa.
- A V8, como toda migração aplicada, não pode mais ser editada ([ADR 0018](0018-migracoes-consolidadas.md)).
