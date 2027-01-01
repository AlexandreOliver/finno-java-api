# ADR 0015: Edição e exclusão de contas

- Status: Adotada; a [ADR 0044](0044-caixinha.md) deixa banco e espécie virarem caixinha.

## Contexto

Não havia como corrigir uma conta depois do cadastro. Um nome digitado errado, ou um saldo inicial e uma data de abertura mal informados ([ADR 0014](0014-saldo-inicial-e-data-de-abertura.md)), ficavam assim para sempre, e o histórico de saldo herdava o erro. Também não havia como remover uma conta que deixou de ser usada.

Excluir uma conta é delicado. Ela guarda dinheiro, e as movimentações e transferências dela compõem o histórico de receitas, despesas e saldos. O rascunho de [política de exclusão de dados](inProgress/deletion-policy.md) pede que cada entidade tenha uma regra própria. Esta é a regra das contas.

## Decisão

### Edição: `PUT /api/v1/accounts/{id}`

- **Campos editáveis:** `label`, `institutionName`, `openingBalanceCents` e `openedOn`. O corpo substitui todos eles, com as mesmas validações do cadastro:
  - o nome é normalizado e não pode ficar vazio;
  - dinheiro em espécie não tem instituição;
  - a abertura não pode ser futura nem anterior a 1970;
  - nome e instituição não se repetem entre as outras contas do usuário (`409`).
- **O tipo (`CASH` ou `BANK`) não muda.** Trocar o tipo mudaria o significado das transferências e do resumo por tipo de local. Uma conta de outro tipo é uma conta nova.
- **O saldo atual não é editável diretamente.** Ele é o saldo inicial mais os lançamentos, então muda pela mesma diferença do saldo inicial. Exemplo: uma conta abriu com R$ 1.000, recebeu R$ 250 em lançamentos e está com R$ 1.250. Se o saldo inicial for corrigido para R$ 800, o saldo atual passa a R$ 1.050. Um valor que passe do limite do saldo responde `400`.
- A conta fica travada durante a edição, como nos lançamentos, para que um lançamento simultâneo não se perca.

### Exclusão: `DELETE /api/v1/accounts/{id}`

- **Só com saldo zero.** Com qualquer outro saldo, a rota responde `409`. Para zerar a conta, é preciso transferir o dinheiro para outra conta ou registrar a saída.
- **E só sem movimentações nem transferências.** Mesmo com saldo zero, uma conta com histórico responde `409`. Apagá-la exigiria apagar o histórico junto, e as receitas, despesas e saldos dos meses passados mudariam.
- A exclusão é permanente, como a das movimentações ([ADR 0006](0006-exclusao-de-movimentacoes.md)), e responde `204`.
- A conta fica travada durante a verificação, então nenhum lançamento entra entre a verificação e a exclusão.

Conta de outro usuário é tratada como inexistente (`404`), nas duas rotas.

## Alternativas descartadas

- **Excluir a conta junto com o histórico (cascata).** Atenderia "saldo zero" à risca, mas mudaria em silêncio os resumos de meses passados e apagaria registros que o usuário pode querer consultar.
- **Arquivar em vez de excluir (exclusão lógica).** Resolveria o caso da conta com histórico: ela sumiria das listas e continuaria nos resumos. Exige uma coluna nova e um critério em toda consulta de contas. Fica para a política geral de exclusão, se contas antigas com histórico se acumularem.
- **Permitir editar o saldo atual.** Quebraria a regra de que o saldo atual é o saldo inicial mais os lançamentos. A correção certa é no saldo inicial ou num lançamento.
- **Permitir trocar o tipo.** Veja a decisão acima.

## Consequências

- Corrigir o saldo inicial ou a data de abertura corrige também o histórico de saldo, que é calculado na hora ([ADR 0013](0013-resumos-calculados-sob-demanda.md)).
- Uma conta usada alguma vez não pode ser excluída, nem com saldo zero. Hoje, a forma de "aposentá-la" é deixá-la com saldo zero. Um arquivamento futuro resolveria isso.
- A conta criada no cadastro do usuário pode ser excluída como qualquer outra. O usuário pode ficar sem contas e cadastrar outras depois.
- O contrato ganha duas rotas; as existentes não mudam.

## Referências

- [Entidade Account](../Entities/Account.md)
- Código: `AccountController` e `AccountService.update` e `AccountService.delete` em `backend/src/main/java/api/financas/`
- Testes: `backend/src/test/java/api/financas/AccountServiceTest.java` e `frontend/src/features/accounts/api/accountsApi.test.ts`
