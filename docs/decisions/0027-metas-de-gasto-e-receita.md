# ADR 0027: Metas de gasto e de receita

- Status: Adotada

## Contexto

Segunda fase do planejamento ([ADR 0028](0028-criterios-projecao-e-simulacao.md)), depois dos planejados ([ADR 0026](0026-receitas-e-despesas-planejadas.md)). O usuário quer metas de gasto e de receita, por categoria ou no total, mensais ou anuais, acompanhadas na visão geral. As metas também serão a base de três critérios da fase 3 (meta de gasto por categoria, meta de gasto total e meta de receita).

## Decisão

### O que é uma meta

- Uma meta tem um tipo: **gasto** é um teto (gastar no máximo); **receita** é um mínimo (receber pelo menos).
- Vale para **uma categoria** ou para o **total** do tipo.
- O período é **mensal** (cada mês do calendário) ou **anual** (de janeiro a dezembro).
- A tabela `goals` (V12) guarda o valor e a **vigência**. O progresso é sempre calculado.

### Vigência

Pedido do usuário: as metas mensais devem valer para um mês específico, e no mês seguinte deve ser possível criar outras ou manter as antigas.

- Cada linha de `goals` vale do período de início (`starts_on`) ao de fim (`ends_on`, ou sem fim). Numa meta anual, o período é o ano.
- **Criar** uma meta no mês escolhido: ela vale **a partir dele**, e continua nos seguintes sem nenhuma ação, ou **só nele**. Se já existe uma meta igual (mesmo tipo, categoria e período) nesse mês, responde `409`. Se existe uma que começa depois, a nova vale até o período anterior a ela.
- **Mudar o valor** no mês escolhido, **só nele** ou **dele em diante**: a vigência se divide, e os períodos anteriores (e, em "só nele", os seguintes) continuam com o valor antigo.
- **Tirar** a meta **só do mês**, **encerrar a partir dele**, ou **excluir de vez** em todos os períodos.
- Tipo, categoria e período não mudam numa meta existente: tira-se uma e cria-se outra.
- Cada mês passado é comparado com o valor que valia nele.
- Duas vigências da mesma meta nunca se sobrepõem; o serviço garante isso ao criar e ao dividir.

### Progresso

`GET /api/v1/goals/progress?month=` devolve, para cada meta, o período que contém o mês pedido (o mês, ou o ano dele) e três números:

- **lançado:** receitas ou despesas do período, com as mesmas somas dos resumos ([ADR 0013](0013-resumos-calculados-sob-demanda.md)). Uma compra parcelada conta cada parcela no mês dela ([ADR 0025](0025-cartao-de-credito-e-compras-parceladas.md)).
- **planejado:** planejados pendentes com data no período, atrasados inclusive. Uma compra planejada parcelada também conta cada parcela no mês dela, por isso uma ocorrência de meses antes pode ter parcelas no período. Ocorrências lançadas já estão no lançado; puladas não contam.
- **situação:**
  - gasto: *dentro da meta*; *em risco*, quando o lançado mais o planejado passa do teto; *estourada*, quando o lançado já passou;
  - receita: *atingida*; *no caminho*, quando o lançado mais o planejado alcança a meta; *abaixo*, quando nem com o planejado alcança.

### Telas

- **Planejamento:** o bloco **Metas**, abaixo da lista do mês, com cada meta num card, em duas colunas ([ADR 0034](0034-grafico-e-lista-mensal-no-planejamento.md)), com o aro de progresso, com setas de mês. Mostra as metas que valem no mês escolhido, e o menu de cada uma traz a vigência ("desde dez/2026", "só em jan/2027"). Criar e mudar o valor abrem o painel lateral; tirar oferece "só deste mês", "encerrar a partir deste mês" e "excluir de vez".
- **Visão geral e Simulador:** o bloco **Metas** do mês (as anuais no ano dele), com um aro por meta. Some da visão geral quando não há metas.
- **Aro de progresso:** a pedido do usuário, substitui a barra em todas as telas (Visão geral, Simulador, Planejamento e Categorias), com o mesmo componente, `GoalRingList`. O lançado vai em cor cheia, o planejado em cor clara, e o percentual, no centro, para em 100% mesmo com a meta ultrapassada. Abaixo do aro, o que falta, resta ou passou (ou "cumprida", na conta exata); ao lado, o nome, o valor da meta e a situação. O valor lançado e o planejado ficam na descrição do aro. Não há legenda nem "no mês"; só as anuais dizem "no ano".
- **Poupança e reserva:** ficam iguais às demais. De quantos meses é a reserva aparece só no Planejamento, ao lado do valor da meta; a base do percentual, o gasto médio, a previsão e o aviso de reserva completa ficam no menu ⋮ da meta, também no Planejamento.
- Uma categoria com meta não pode ser excluída (`409`): exclui-se a meta antes, como acontece com os planejados.

## Alternativas descartadas

- **Uma meta sem vigência, com um valor só.** Foi a primeira versão, antes do merge: mudar o valor mudava também como os meses passados apareciam, e não havia como ter um valor diferente num mês só.
- **Metas presas a cada mês, com "copiar do mês anterior".** Exigiria uma ação todo mês; esquecida, o mês ficaria sem metas. Com a vigência, a meta continua sozinha até ser mudada.
- **Uma regra de unicidade no banco.** Com vigências, a regra é "sem sobreposição no tempo", que exigiria uma restrição de exclusão no Postgres; fica no serviço, como outras regras de negócio.
- **Contar só o lançado.** Sem o planejado, a meta só avisaria depois de estourar. Com ele, aparece "em risco" antes.
- **Meta anual proporcional ao mês ("até dezembro, 1/12 por mês").** Gastos e receitas não se distribuem por igual (13º, IPVA); a meta anual compara o ano inteiro, e o planejado mostra o que ainda vem.
- **Metas por conta.** Não foi pedido; categorias e total cobrem os critérios previstos.

## Consequências

- O usuário vê, mês a mês, se está dentro dos tetos e perto das metas de receita, já contando o que está planejado.
- A fase 3 pode usar o mesmo cálculo para os critérios de meta, sobre o realizado e sobre os meses projetados.
- Uma consulta a mais na visão geral, com somas agrupadas e o cálculo dos planejados do período.
- Mudanças "só neste mês" criam até três linhas para a mesma meta (antes, o mês e depois). Linhas vizinhas com o mesmo valor não são juntadas; isso não muda nenhum resultado.
- As compras no cartão contam pela data da compra, não pelo vencimento da fatura: o pagamento da fatura é uma transferência ([ADR 0025](0025-cartao-de-credito-e-compras-parceladas.md)) e não conta de novo.
