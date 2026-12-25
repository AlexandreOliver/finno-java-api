# ADR 0021: Saldo por conta ao longo do ano e lista unificada de movimentações

- Status: Adotada

## Contexto

A nova tela de Contas, aprovada no desenho da proposta B revisada, precisa de duas coisas que a API não tinha:

- **O saldo de cada conta no fim de cada mês de um ano**, com um seletor de ano. Ao escolher um mês no gráfico, a tela mostra o saldo no fim dele e quanto entrou, saiu e foi transferido naquela conta.
- **Receitas, despesas e transferências na mesma lista**, na tela de Transações. Até aqui, `/transactions` só listava receitas e despesas, e `/transfers` devolvia as transferências sem paginação.

Com o livro-razão ([ADR 0020](0020-livro-razao.md)), as duas coisas viram consultas diretas: o saldo por conta é uma soma das linhas, e a lista unificada é uma paginação dos cabeçalhos.

## Decisão

### `GET /api/v1/summary/account-balance-history?year=YYYY&timeZone=…`

- Devolve, para cada conta do usuário, um ponto por mês, de janeiro até o mês corrente no fuso informado (até dezembro, para anos passados). Cada ponto traz o saldo no fim do mês e, do próprio mês, as receitas, as despesas, as transferências recebidas e as enviadas.
- O cálculo é o mesmo do saldo total ([ADR 0013](0013-resumos-calculados-sob-demanda.md)): parte do saldo atual de cada conta e desconta, de trás para frente, o que as linhas mudaram depois de cada mês. É uma só consulta agrupada por conta e mês, sem ler as movimentações uma a uma.
- Meses que terminam antes da abertura não contam o saldo inicial ([ADR 0014](0014-saldo-inicial-e-data-de-abertura.md)), mas o saldo continua sendo um número, e não `null`. Assim, a soma das contas em cada mês é exatamente o ponto do mesmo mês em `/summary/balance-history`. A resposta traz `openedOn`, e a tela decide como mostrar os meses anteriores à abertura.
- Fica em `/summary`, ao lado do saldo total, e não em `/accounts/{id}`, para que a tela carregue todas as contas de uma vez e troque de conta sem nova chamada.

### `GET /api/v1/movements`

- Lista receitas, despesas e transferências numa só paginação, das mais recentes para as mais antigas, com os mesmos parâmetros e limites de `/transactions` ([ADR 0012](0012-listagem-paginada-de-movimentacoes.md)). `type` aceita também `TRANSFERENCIA`.
- Cada item tem `type`, `description`, `amountCents` (positivo), `occurredAt` e `timeZone`. Receitas e despesas preenchem `account*` e `category*`; transferências preenchem `sourceAccount*` e `targetAccount*`. Os campos do outro tipo vêm `null`.
- Regras dos filtros para as transferências:
  - `accountId` encontra a transferência se a conta for a de origem ou a de destino.
  - `categoryId` nunca encontra transferências, que não têm categoria.
  - `q` procura na descrição e, só nas transferências, também no nome das contas de origem e de destino. Uma receita não aparece só porque o nome da conta dela contém o texto, para que a busca continue igual à de `/transactions`.
- Os totais valem para o filtro inteiro: `revenueCents` e `expenseCents` só com receitas e despesas, e `transfersCents` com a soma das transferências.
- A paginação é feita pelos cabeçalhos, um por movimentação; as linhas e as contas da página são carregadas numa segunda consulta. São quatro consultas por página, qualquer que seja o tamanho.
- É uma rota nova, só de leitura. Cadastro, edição e exclusão continuam em `/transactions` e `/transfers`.

## Alternativas descartadas

- **Mudar `GET /transactions` para devolver também as transferências.** Quebraria o formato que o frontend usa hoje no mesmo deploy, e o nome `transactions` passaria a significar duas coisas. A rota nova deixa o frontend migrar na etapa seguinte; `GET /transactions` pode sair depois.
- **Um item com o efeito já calculado para a conta filtrada** (por exemplo, uma transferência de saída como valor negativo). Misturaria a visão de uma conta com a lista geral. Quem filtra por conta compara `sourceAccountId` com a conta para saber o sentido.
- **Saldo `null` antes da abertura da conta.** Mais direto para a tela, mas quebraria a soma igual ao saldo total, e lançamentos anteriores à abertura, que a API aceita, ficariam escondidos.
- **Uma rota de histórico por conta (`/accounts/{id}/balance-history`).** Exigiria uma chamada a cada troca de conta, ou uma por conta ao abrir a tela.

## Consequências

- A tela de Contas carrega o histórico de todas as contas com uma chamada por ano escolhido. A de Transações passa a usar `/movements`.
- A soma das contas em cada mês igual ao saldo total é coberta por teste e serve para conferir as duas rotas.
- Há duas listagens paginadas com regras parecidas. A validação de página, tamanho e busca é compartilhada (`SearchParams`), e a remoção de `GET /transactions` fica registrada no roadmap. Feita na [ADR 0023](0023-remocao-da-listagem-de-transacoes.md).

## Referências

- Rotas: `SummaryController` e `MovementController`, em `backend/src/main/java/api/financas/controllers/`
- Serviços: `SummaryService.accountBalanceHistory` e `MovementService`
- Consultas: `LedgerEntryRepository.sumByAccountAndMonthSince` e `MovementSearchImpl`
- Testes: `MovementSearchIntegrationTest` (Postgres), `MovementServiceTest` e `SummaryServiceTest`
- Documentação: [resumos do painel](../flows/dashboard-summary.md) e [livro-razão](../Entities/Ledger.md)
