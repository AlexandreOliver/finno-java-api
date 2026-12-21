# ADR XXXX: Política de exclusão de dados

- Status: pendente

## Contexto

Durante a vida de qualquer sistema ações de deleção de dados e entidades são frequentes, mas isso causa problemas de integridade dos dados e auditoria.
Cada entidade deve ser analisada considerando seu significado para o negócio e criado uma política de exclusão consistente.

## Ideias

- Contas: decidido na [ADR 0015](../0015-edicao-e-exclusao-de-contas.md). Só se exclui uma conta com saldo zero e sem lançamentos; o arquivamento ficou como alternativa para contas com histórico.
- Movimentações: exclusão permanente que reverte o saldo ([ADR 0006](../0006-exclusao-de-movimentacoes.md)).


## Consequências



## Referencias

- 
