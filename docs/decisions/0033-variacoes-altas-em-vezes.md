# ADR 0033: Variações acima de 100% mostradas em vezes

- Status: Adotada

## Contexto

Na Visão geral e em Categorias, a comparação com o período anterior ou com a média costuma passar de 100%, porque valores pequenos variam muito de um mês para o outro. Porcentagens como "+260%" são difíceis de ler, e o usuário pediu um formato mais amigável.

## Decisão

Aumentos e reduções acima de 100% aparecem em vezes, por faixa:

| Variação | Aumento | Redução |
| --- | --- | --- |
| até 100% | porcentagem, como antes ("+100%") | porcentagem ("−100%") |
| acima de 100%, até 150% | `+2x` | `−2x` |
| acima de 150%, até 200% | `+2.5x` | `−2.5x` |
| acima de 200%, até 250% | `+3x` | `−3x` |
| acima de 250%, abaixo de 300% | `+3.5x` | `−3.5x` |
| 300% ou mais | `4x` | `−4x` |

- A faixa é escolhida pela variação exata, antes de arredondar.
- Reduções acima de 100% só existem quando o valor passa a ser negativo, como no Resultado e no saldo. Receitas, despesas e categorias caem no máximo 100% e continuam em porcentagem.
- Vale para os indicadores da Visão geral e, em Categorias, para a diferença do período, o ranking e a comparação com o ano anterior. A regra fica em `formatMultiplier`, em `frontend/src/shared/lib/format.ts`, usada pelas duas telas. Na Visão geral, a variação fica no canto superior direito de cada card, só com o sinal e o número; "em relação ao mês anterior" aparece ao passar o mouse e para leitores de tela. As cores não mudam ([ADR 0031](0031-tela-de-categorias-com-analise.md)).

## Alternativas descartadas

- **Mostrar o múltiplo exato** ("3,6x"). Volta a pedir leitura de um número preciso; as faixas bastam para dar a ordem de grandeza.

## Consequências

- O texto é aproximado, e toda variação a partir de 300% aparece como `4x` ou `−4x`, mesmo que seja muito maior. Os valores comparados continuam na API e, em Categorias, na tela.
- No Resultado e no saldo, que podem ser negativos no mês anterior, o múltiplo indica o tamanho da variação sobre essa base, não uma multiplicação do valor.
