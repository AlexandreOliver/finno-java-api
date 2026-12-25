# Rascunho: metas, critérios e análise financeira

- Status: em discussão (não é decisão adotada)

Próximas fases depois dos planejados ([ADR 0026](../0026-receitas-e-despesas-planejadas.md)), conversadas com o usuário em 25/12/2026. Viram ADRs quando forem implementadas.

## Fase 2: metas

Metas de gasto e de receita, por categoria ou totais, mensais ou anuais, acompanhadas na visão geral.

## Fase 3: critérios, projeção e simulação

Um único motor avalia, mês a mês, **critérios** configuráveis sobre três conjuntos de dados:

1. **realizado** (o passado): quadro de saúde do mês na visão geral;
2. **projetado** (os próximos meses): planejados mais as parcelas já existentes, partindo do patrimônio total de hoje (o mesmo número da visão geral; não se prevê de qual conta sai cada fatura);
3. **cenários**: simulação de uma compra, como "relógio de R$ 500 no cartão em janeiro", testando 1x, 2x, 3x… (e um preço à vista com desconto, se houver).

Critérios em tipos prontos, com parâmetros (fórmulas livres foram descartadas: difíceis de validar e de ler). O usuário escolheu usar estes:

- sobra mínima no mês (receitas − despesas ≥ valor);
- reserva mínima (patrimônio projetado ≥ valor ou ≥ N meses de despesas);
- meta de gasto por categoria;
- meta de gasto total (mensal ou anual);
- meta de receita;
- taxa de poupança mínima;
- peso das parcelas (parcelas do mês ≤ % da receita prevista);
- teto da fatura do cartão.

"Prazo final das parcelas" foi descartado pelo usuário.

Cada critério é **configurável pelo usuário** como obrigatório (a opção que falha é descartada) ou desejável (a opção perde pontos). Na simulação, a recomendação é o menor número de parcelas que cumpre todos os obrigatórios; empate decidido pelos desejáveis.

Sem juros, o total de uma compra é igual em qualquer número de parcelas; a escolha é sobre quando o dinheiro sai e se algum mês fica abaixo dos critérios.
