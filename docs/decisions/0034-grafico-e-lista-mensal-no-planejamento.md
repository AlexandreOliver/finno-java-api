# ADR 0034: Gráficos e lista mensal no Planejamento

- Status: Adotada

## Contexto

O Planejamento mostrava os próximos doze meses numa janela com três meses recolhidos, e era preciso rolar e abrir cada um. O usuário pediu gráficos de duas barras com as receitas e as despesas planejadas, em cores diferentes, uma lista dos planejados de cada mês e os cards das metas em duas colunas. Pediu também gráficos que mostrem como o patrimônio e o saldo vão evoluir, se crescem ou diminuem, porque essa é a função da tela.

## Decisão

- **Gráfico "Evolução do patrimônio":** no alto da tela, uma linha com o patrimônio no fim de cada um dos doze meses. O título diz quanto ele cresce ou diminui de hoje até o último mês. O ponto de partida é o saldo total de hoje.
- **Gráfico "Saldo de cada mês":** receitas menos despesas do mês, em barras acima do zero quando sobra e abaixo quando falta, com quantos meses fecham no negativo.
- **De onde vêm:** os dois usam a projeção da [ADR 0028](0028-criterios-projecao-e-simulacao.md) (`GET /api/v1/analysis/projection`), com o já lançado e os planejados pendentes. A Análise financeira mostrava os mesmos números até a [ADR 0038](0038-metas-no-lugar-dos-criterios.md). A tela avisa que gastos não planejados ficam de fora.
- **Gráfico "Planejado por mês":** duas barras lado a lado, receitas e despesas, para cada um dos doze meses a partir do atual, na mesma escala. Passar o mouse ou focar mostra os valores; clicar escolhe o mês da lista. Os três gráficos destacam o mesmo mês, e clicar em qualquer um o escolhe.
- **Lista "Planejados do mês":** um mês por vez, já aberto, com receitas, despesas e saldo e as ações de lançar, pular e desfazer. As setas percorrem os mesmos doze meses. Os atrasados de meses anteriores ficam num resumo recolhido no alto da lista.
- **Valores planejados:** o gráfico "Planejado por mês" e os totais da lista somam o valor **previsto**, inclusive das ocorrências já lançadas, mesmo que o lançamento tenha outro valor (que continua aparecendo na linha). As puladas não contam. Antes, uma lançada entrava pelo valor do lançamento.
- **Metas em duas colunas:** os cards ficam em duas colunas e, abaixo de 640 px, em uma, porque os valores não cabem em metade da tela do celular. O bloco mantém as próprias setas de mês, que alcançam meses passados.
- **Cores das barras:** `finno-bar-revenue` e `finno-bar-expense`, em `frontend/src/index.css`. São o verde e o vermelho do app em outro tom, porque os usados em textos quase se confundem para quem tem daltonismo. A legenda e a ordem fixa das barras também identificam cada uma.

A API não muda. Esta decisão substitui o arranjo de tela da [ADR 0026](0026-receitas-e-despesas-planejadas.md) e o dos cards da [ADR 0027](0027-metas-de-gasto-e-receita.md).

## Alternativas descartadas

- **Manter os doze meses recolhidos, abaixo do gráfico.** Repetiria os totais do gráfico e deixaria a lista de cada mês a um clique a mais.
- **Incluir uma estimativa dos gastos não planejados, pela média dos meses anteriores.** Contaria duas vezes o que também está planejado, e não há como separar os dois com segurança.
- **Patrimônio com o eixo fora do zero.** Exageraria variações pequenas; a Visão geral também parte do zero.
- **Somar o valor lançado quando houver.** Misturaria previsto com realizado num gráfico pedido para os valores planejados.
- **Duas colunas de metas também no celular.** Os valores e a situação quebrariam em várias linhas.

## Consequências

- Os doze meses se comparam de uma vez, e a lista do mês não rola dentro de uma janela.
- A lista mostra um mês por vez; para ver outro, clica-se no gráfico ou nas setas.
- A evolução é tão boa quanto o que está planejado: sem os gastos do dia a dia cadastrados, o patrimônio previsto fica otimista.
- O "Saldo de cada mês" pode diferir do "Saldo planejado" da lista no mês atual, porque conta também os lançamentos que não vieram de um planejado.
- Uma consulta a mais na tela, a da projeção.
- Um valor muito alto num mês achata as barras dos outros, que têm os valores no balão.
