# ADR 0027: Metas de gasto e de receita

- Status: Adotada

## Contexto

Segunda fase do planejamento ([rascunho](inProgress/metas-criterios-e-analise.md)), depois dos planejados ([ADR 0026](0026-receitas-e-despesas-planejadas.md)). O usuário quer metas de gasto e de receita, por categoria ou no total, mensais ou anuais, acompanhadas na visão geral. As metas também serão a base de três critérios da fase 3 (meta de gasto por categoria, meta de gasto total e meta de receita).

## Decisão

### O que é uma meta

- Uma meta tem um tipo: **gasto** é um teto (gastar no máximo); **receita** é um mínimo (receber pelo menos).
- Vale para **uma categoria** ou para o **total** do tipo.
- O período é **mensal** (cada mês do calendário) ou **anual** (de janeiro a dezembro).
- Há uma meta por tipo, categoria e período. A mesma categoria pode ter uma meta mensal e outra anual. Repetir responde `409`.
- A tabela `goals` (V12) guarda só a regra e o valor. O progresso é sempre calculado.

### Progresso

`GET /api/v1/goals/progress?month=` devolve, para cada meta, o período que contém o mês pedido (o mês, ou o ano dele) e três números:

- **lançado:** receitas ou despesas do período, com as mesmas somas dos resumos ([ADR 0013](0013-resumos-calculados-sob-demanda.md)). Uma compra parcelada conta cada parcela no mês dela ([ADR 0025](0025-cartao-de-credito-e-compras-parceladas.md)).
- **planejado:** planejados pendentes com data no período, atrasados inclusive. Uma compra planejada parcelada também conta cada parcela no mês dela, por isso uma ocorrência de meses antes pode ter parcelas no período. Ocorrências lançadas já estão no lançado; puladas não contam.
- **situação:**
  - gasto: *dentro da meta*; *em risco*, quando o lançado mais o planejado passa do teto; *estourada*, quando o lançado já passou;
  - receita: *atingida*; *no caminho*, quando o lançado mais o planejado alcança a meta; *abaixo*, quando nem com o planejado alcança.

### Telas

- **Planejamento:** o bloco **Metas**, abaixo dos planejados, com criar e editar no painel lateral e excluir com confirmação.
- **Visão geral:** o bloco **Metas** do mês escolhido (as anuais no ano dele), com uma barra por meta: o lançado em cor cheia, o planejado em cor clara e um traço no valor da meta. Some quando não há metas.
- Uma categoria com meta não pode ser excluída (`409`): exclui-se a meta antes, como acontece com os planejados.

## Alternativas descartadas

- **Guardar o histórico de valores da meta.** Mudar o valor de uma meta muda também como os meses passados aparecem. Guardar uma vigência para cada valor resolveria, mas complicaria cadastro e consulta para pouco ganho agora; pode ser revisto se o usuário sentir falta.
- **Contar só o lançado.** Sem o planejado, a meta só avisaria depois de estourar. Com ele, aparece "em risco" antes.
- **Meta anual proporcional ao mês ("até dezembro, 1/12 por mês").** Gastos e receitas não se distribuem por igual (13º, IPVA); a meta anual compara o ano inteiro, e o planejado mostra o que ainda vem.
- **Metas por conta.** Não foi pedido; categorias e total cobrem os critérios previstos.

## Consequências

- O usuário vê, mês a mês, se está dentro dos tetos e perto das metas de receita, já contando o que está planejado.
- A fase 3 pode usar o mesmo cálculo para os critérios de meta, sobre o realizado e sobre os meses projetados.
- Uma consulta a mais na visão geral, com somas agrupadas e o cálculo dos planejados do período.
