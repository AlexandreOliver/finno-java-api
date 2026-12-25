# ADR 0034: Gráfico e lista mensal no Planejamento

- Status: Adotada

## Contexto

O Planejamento mostrava os próximos doze meses numa janela com três meses recolhidos, e era preciso rolar e abrir cada um. O usuário pediu gráficos de duas barras com as receitas e as despesas planejadas, em cores diferentes, uma lista dos planejados de cada mês e os cards das metas em duas colunas.

## Decisão

- **Gráfico "Planejado por mês":** duas barras lado a lado, receitas e despesas, para cada um dos doze meses a partir do atual, na mesma escala. Passar o mouse ou focar mostra os valores; clicar escolhe o mês da lista.
- **Lista "Planejados do mês":** um mês por vez, já aberto, com receitas, despesas e saldo e as ações de lançar, pular e desfazer. As setas percorrem os mesmos doze meses. Os atrasados de meses anteriores ficam num resumo recolhido no alto da lista.
- **Valores planejados:** o gráfico e os totais somam o valor **previsto**, inclusive das ocorrências já lançadas, mesmo que o lançamento tenha outro valor (que continua aparecendo na linha). As puladas não contam. Antes, uma lançada entrava pelo valor do lançamento.
- **Metas em duas colunas:** os cards ficam em duas colunas e, abaixo de 640 px, em uma, porque os valores não cabem em metade da tela do celular. O bloco mantém as próprias setas de mês, que alcançam meses passados.
- **Cores das barras:** `finno-bar-revenue` e `finno-bar-expense`, em `frontend/src/index.css`. São o verde e o vermelho do app em outro tom, porque os usados em textos quase se confundem para quem tem daltonismo. A legenda e a ordem fixa das barras também identificam cada uma.

A API não muda. Esta decisão substitui o arranjo de tela da [ADR 0026](0026-receitas-e-despesas-planejadas.md) e o dos cards da [ADR 0027](0027-metas-de-gasto-e-receita.md).

## Alternativas descartadas

- **Manter os doze meses recolhidos, abaixo do gráfico.** Repetiria os totais do gráfico e deixaria a lista de cada mês a um clique a mais.
- **Somar o valor lançado quando houver.** Misturaria previsto com realizado num gráfico pedido para os valores planejados.
- **Duas colunas de metas também no celular.** Os valores e a situação quebrariam em várias linhas.

## Consequências

- Os doze meses se comparam de uma vez, e a lista do mês não rola dentro de uma janela.
- A lista mostra um mês por vez; para ver outro, clica-se no gráfico ou nas setas.
- Um valor muito alto num mês achata as barras dos outros, que têm os valores no balão.
