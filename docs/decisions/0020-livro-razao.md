# ADR 0020: Livro-razão para movimentações e transferências

- Status: Adotada
- Revê a persistência da [ADR 0007](0007-transferencias-entre-locais.md) e as consultas da [ADR 0013](0013-resumos-calculados-sob-demanda.md); as regras de negócio delas continuam valendo.

## Contexto

Até a V6, receitas e despesas ficavam em `transactions`, com uma conta, e transferências em `transfers`, com conta de origem e de destino. Esse desenho funcionava enquanto as telas só precisavam de totais de receitas e despesas. Com o tempo, as necessidades mudaram:

- **As consultas importantes passaram a ser por conta.** A nova tela de Contas mostra o saldo de cada conta no fim de cada mês. Com duas tabelas, isso exigia somar `transactions`, somar o que entrou e o que saiu em `transfers` e juntar tudo no código, como o resumo mensal já fazia com três consultas.
- **A mesma exceção se repetia.** Cada funcionalidade nova perguntava "e as transferências?": a soma por conta, o histórico, a verificação antes de excluir uma conta e, em seguida, a lista de Transações com as transferências misturadas aos lançamentos.
- **O roadmap traz movimentações que não cabem em duas tabelas**: cartão de crédito, compras parceladas, gastos planejados e recorrentes, metas e planejamento. Uma compra parcelada toca a mesma conta em vários meses; uma transferência com tarifa mexe em três valores. Cada caso viraria uma tabela ou uma regra nova.
- **O saldo guardado em `accounts.balance` não podia ser conferido.** Ele é atualizado a cada gravação. Se um erro o deixasse errado, não haveria de onde recalcular.

## Decisão

- **Cada movimentação é um cabeçalho em `movements`**: dono, tipo (`kind`), descrição, categoria, valor nominal positivo em centavos, data e hora local com o fuso ([ADR 0011](0011-data-hora-local-com-fuso.md)) e momento do registro.
  - `kind` é `ENTRADA`, `SAIDA` ou `TRANSFERENCIA`. Os dois primeiros usam os mesmos nomes de `TransactionType` e das categorias ([ADR 0008](0008-categorias-do-sistema-e-do-usuario.md)).
  - A categoria é obrigatória em receitas e despesas e nula em transferências; a descrição é obrigatória em receitas e despesas e opcional em transferências. Os dois são garantidos por `CHECK` no banco.
- **O efeito no dinheiro fica em linhas por conta, em `ledger_entries`**, com valor com sinal: positivo entra na conta, negativo sai. Cada linha guarda uma cópia da data local do cabeçalho, para somar por conta e mês sem juntar as tabelas.
  - Receita: uma linha positiva. Despesa: uma linha negativa.
  - Transferência: uma linha negativa na origem e uma positiva no destino, que somam zero.
- **O que é por conta sai das linhas, e o que é receita ou despesa sai dos cabeçalhos.** O saldo, a variação de cada conta no mês, as transferências recebidas e enviadas e o saldo total ao longo do ano são somas de `ledger_entries`. No saldo total, as duas linhas de uma transferência se anulam sem filtro nenhum. Receitas, despesas e despesas por categoria são somas de `movements` filtradas por tipo, concentradas em poucas consultas do `MovementRepository`.
- **`accounts.balance` continua guardado, como atalho**, e é sempre o saldo inicial mais a soma das linhas da conta. Toda gravação passa por `LedgerPosting`, que aplica as linhas nos saldos (ou as desfaz, antes de editar ou excluir) com as contas travadas na ordem do id, como antes.
- **A API não muda nesta etapa.** `/transactions`, `/transfers` e `/summary` respondem no mesmo formato e com os mesmos ids. As rotas de transações só encontram receitas e despesas, e as de transferências só encontram transferências: o id de uma não funciona na outra (`404`).
- **A migração V7 copia os dados**, com os mesmos ids, e confere que cada saldo guardado bate com o saldo inicial mais as linhas. Se alguma conta não bater, a migração falha e nada dela é aplicado.
- **As tabelas antigas ficam guardadas como `legacy_transactions` e `legacy_transfers`**, sem uso e sem chaves estrangeiras, como caminho de volta enquanto a mudança é nova. Uma migração posterior as apaga, depois que os números forem conferidos em produção. Feito na V8 ([ADR 0024](0024-remocao-das-tabelas-legacy.md)).

## Alternativas descartadas

- **Manter as duas tabelas e juntar só na leitura, com uma view `UNION ALL`.** Resolveria a lista unificada com pouco risco, mas cada consulta por conta continuaria tratando transferências à parte, e cartão, parcelas e tarifas não teriam onde morar. Foi a recomendação até o roadmap deixar claro que essas funcionalidades vêm.
- **Uma tabela genérica de movimentações, sem linhas por conta** (o tipo `TRANSFERENCIA` mais uma coluna de conta de destino). Toda consulta por conta precisaria olhar duas colunas, e cada movimentação que toca mais de duas contas, ou a mesma conta em datas diferentes, exigiria colunas novas.
- **Calcular o saldo só pelas linhas, sem `accounts.balance`.** Seria o modelo mais puro, mas a lista de contas passaria a somar todas as linhas a cada consulta, e as travas contra gravações simultâneas, que hoje ficam na linha da conta, perderiam o seu ponto natural. O saldo guardado fica, conferível pelas linhas.
- **Apagar as tabelas antigas na própria V7.** Mais simples, mas tiraria a cópia de dentro do banco no momento de maior risco. A cópia fica até a migração seguinte, além do *branch* da Neon recomendado antes do deploy ([ambientes e deploy](../deploy.md)).

## Consequências

- O gráfico de saldo por conta e a lista de Transações com as transferências viram consultas diretas sobre o livro-razão. Ficam para a etapa seguinte, com as mudanças de contrato documentadas.
- Cartão de crédito, parcelas e tarifas poderão ser novos tipos de cabeçalho com as linhas que precisarem, cada um com a sua ADR. Gastos planejados e recorrentes ficam fora do livro-razão, em tabelas próprias que geram movimentações quando acontecem, para o saldo nunca misturar o realizado com o previsto.
- Uma movimentação pode ter várias linhas na mesma conta (por exemplo, parcelas em meses diferentes), então não há restrição de unicidade entre movimentação e conta.
- Somas de receitas e despesas precisam filtrar o tipo. Para que ninguém esqueça o filtro, elas ficam no `MovementRepository`, com testes, e não espalhadas pelos serviços.
- Receitas e despesas migradas recebem como `created_at` o momento da V7, porque a tabela antiga não guardava quando cada uma foi registrada. Nenhuma listagem ordena receitas e despesas por esse campo.
- Excluir um cabeçalho exclui as suas linhas (`ON DELETE CASCADE` e `orphanRemoval`). A política de exclusão definitiva das [ADR 0006](0006-exclusao-de-movimentacoes.md) e [ADR 0007](0007-transferencias-entre-locais.md) continua a mesma.
- Excluir uma conta continua exigindo saldo zero e nenhum lançamento ([ADR 0015](0015-edicao-e-exclusao-de-contas.md)); "nenhum lançamento" passa a ser "nenhuma linha no livro-razão".

## Referências

- Migração: `backend/src/main/resources/db/migration/V7__ledger.sql`
- Entidades: `MovementEntity` e `LedgerEntryEntity`, em `backend/src/main/java/api/financas/entity/`; tipos em `enums/MovementKind.java`
- Consultas: `MovementRepository`, `LedgerEntryRepository` e `TransactionSearchImpl`, em `backend/src/main/java/api/financas/persistence/`
- Saldos: `backend/src/main/java/api/financas/services/LedgerPosting.java`
- Testes: `LedgerMigrationTest` (migração sobre dados da V6, inclusive saldo que não bate), `TransactionServiceTest`, `TransferServiceTest` e `SummaryServiceTest`
- Documentação: [livro-razão](../Entities/Ledger.md)
