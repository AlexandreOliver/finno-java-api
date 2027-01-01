# Documentação do Finno

Este diretório registra o comportamento atual do sistema e as decisões que orientam sua evolução.

## Índice

- [Roadmap](Roadmap.md): etapas sugeridas, sem datas ou compromissos implícitos.
- [Ambientes e deploy](deploy.md): perfis local e de produção, variáveis de ambiente, banco na Neon, API no Cloud Run e frontend na Vercel.
- [Consultas SQL](sql/): consultas só de leitura para rodar no banco de produção, como a conferência das tabelas antigas antes da V8 ([ADR 0024](decisions/0024-remocao-das-tabelas-legacy.md)).
- [Fluxo de autenticacao](flows/authentication.md): registro, login e uso do token.
- [Resumos do painel](flows/dashboard-summary.md): totais do mês, despesas por categoria, variação das contas, saldo total e saldo de cada conta ao longo do ano.
- [Entidade User](Entities/User.md): atributos, regras e persistência.
- [Entidade Account](Entities/Account.md): atributos, regras e persistência, inclusive o cartão de crédito e as faturas ([ADR 0025](decisions/0025-cartao-de-credito-e-compras-parceladas.md)).
- [Entidade Category](Entities/Category.md): atributos, relacionamento com movimentações e a tela de Categorias com análise por categoria ([ADR 0031](decisions/0031-tela-de-categorias-com-analise.md)).
- [Entidade Transaction](Entities/Transaction.md): atributos e regras definidas para movimentações.
- [Entidade Transfer](Entities/Transfer.md): transferências entre locais de dinheiro, que não alteram o total.
- [Planejados](Entities/PlannedItem.md): receitas e despesas esperadas, com ocorrências calculadas, lançar e pular ([ADR 0026](decisions/0026-receitas-e-despesas-planejadas.md)).
- [Metas](Entities/Goal.md): tetos de gasto e mínimos de receita, por categoria ou no total, mensais ou anuais, com progresso calculado ([ADR 0027](decisions/0027-metas-de-gasto-e-receita.md)), e metas de poupança e de reserva de emergência ([ADR 0030](decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md)).
- [Calendário de limite diário](decisions/0036-calendario-de-limite-diario.md): quanto dá para gastar em cada dia, com a meta de poupança, os planejados e as parcelas separados antes (ADR 0036).
- [Saldo disponível, reserva e investido](decisions/0037-saldo-disponivel-reserva-e-investido.md): as três partes do patrimônio, em todas as telas, e a previsão do disponível (ADR 0037).
- [Meses sem renda](decisions/0039-meses-sem-renda.md): até onde o simulador julga uma compra e como a previsão usa a reserva (ADR 0039).
- [Empréstimos a outras pessoas](decisions/0041-emprestimos-a-outras-pessoas.md): a conta "A receber", devoluções e baixas, sem virar receita (ADR 0041).
- [Reembolso de compras no cartão](decisions/0042-reembolso-de-compras-no-cartao.md): o reembolso sai da despesa, no mês da compra, sem virar receita (ADR 0042).
- [Tratamento das contas](decisions/0043-tratamento-das-contas.md): disponível, só patrimônio ou fora dele, como o cartão de transporte, em que a recarga é a despesa (ADR 0043).
- [Caixinha](decisions/0044-caixinha.md): o tipo de conta para dinheiro separado para um fim (ADR 0044).
- [Análise financeira](flows/financial-analysis.md): a projeção dos próximos meses e o simulador de compras parceladas, avaliados pelas metas ([ADR 0038](decisions/0038-metas-no-lugar-dos-criterios.md)), e os indicadores de `GET /api/v1/statistics` ([ADR 0030](decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md) e [ADR 0040](decisions/0040-custo-fixo-e-custo-minimo.md)).
- [Livro-razão](Entities/Ledger.md): como receitas, despesas e transferências são gravadas, em cabeçalhos (`movements`) e linhas por conta (`ledger_entries`), e a lista unificada `GET /api/v1/movements`.
- [Decisoes de arquitetura](decisions/README.md): ADRs (registros de decisões).
- [Rotas e dados pendentes para o frontend](api/rotas-pendentes.md): registro do que o frontend precisou da API para deixar os dados de exemplo (concluído; veja a ADR 0016).

## Como manter

- Atualize o fluxo e a entidade quando o comportamento ou o modelo mudar.
- Registre decisões importantes em um ADR quando forem tomadas; não use ADR para ideias ainda em discussão.
- No roadmap, mova itens entre **Proposto**, **Em andamento** e **Concluído**. Evite estimativas de data sem planejamento explicito.
- Prefira documentar o motivo e as consequências de uma decisão, em vez de repetir detalhes óbvios do codigo.
