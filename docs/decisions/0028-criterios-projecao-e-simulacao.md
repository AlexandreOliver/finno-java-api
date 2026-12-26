# ADR 0028: Critérios, projeção e simulador de compras

- Status: Adotada em parte; os critérios, os pesos e a recomendação foram substituídos pelas metas na [ADR 0038](0038-metas-no-lugar-dos-criterios.md). A projeção e os números do mês continuam valendo

## Contexto

Terceira fase do planejamento, depois dos planejados ([ADR 0026](0026-receitas-e-despesas-planejadas.md)) e das metas ([ADR 0027](0027-metas-de-gasto-e-receita.md)). O pedido do usuário: "Pretendo comprar um relógio de 500 reais no crédito, mas quero saber como minhas contas ficarão com esse gasto futuro e entender em quantas vezes é melhor", com uma análise robusta e critérios personalizados, como "bate ou não as metas de gasto".

O usuário escolheu oito critérios ("prazo final das parcelas" foi descartado) e pediu que o peso de cada um fosse configurável.

Este documento substitui o rascunho `inProgress/metas-criterios-e-analise.md`, que planejou as fases 2 e 3.

## Decisão

### Critérios

Um critério é uma regra testada mês a mês. É de um **tipo pronto**, com parâmetros, e tem um **peso**: **obrigatório** ou **desejável**. A tabela `criteria` (V13) guarda o tipo, o peso e os parâmetros.

| Tipo | Passa quando | Parâmetro |
|------|--------------|-----------|
| `MIN_SURPLUS` (sobra mínima) | receitas − despesas do mês ≥ valor | `amountCents` (pode ser 0) |
| `MIN_RESERVE` (reserva mínima) | patrimônio no fim do mês ≥ valor, ou ≥ N meses de despesa | `amountCents` **ou** `months` (1 a 60) |
| `CATEGORY_GOALS` | todas as metas de gasto por categoria que valem no mês são cumpridas | nenhum |
| `TOTAL_SPENDING_GOALS` | as metas de gasto total são cumpridas | nenhum |
| `REVENUE_GOALS` | as metas de receita são atingidas | nenhum |
| `MIN_SAVINGS_RATE` (taxa de poupança) | sobra ≥ % da receita do mês | `percent` (1 a 100) |
| `MAX_INSTALLMENT_LOAD` (peso das parcelas) | parcelas do mês ≤ % da receita do mês | `percent` |
| `CARD_INVOICE_CEILING` (teto da fatura) | fatura do cartão no mês ≤ valor | `accountId` (um cartão) e `amountCents` > 0 |

- Um critério de cada tipo por usuário; o teto da fatura, um por cartão (`409` se repetir). Parâmetros que não cabem no tipo respondem `400`.
- Editar muda o peso e os parâmetros; o tipo e o cartão não mudam.
- Os critérios são **globais**: valem do mesmo jeito em todos os meses, sem vigência. O que muda de um mês para outro são as metas, que têm vigência própria, e os números do mês.
- O teto da fatura é excluído junto com o cartão.
- Os critérios de meta usam as metas da [ADR 0027](0027-metas-de-gasto-e-receita.md), cada uma com o valor que vale no mês. Uma meta anual compara o ano inteiro em que o mês está. Um critério de meta sem metas no mês passa.

### O motor e os números do mês

Um único motor (`AnalysisEngine`, sem acesso ao banco) avalia os critérios em cada mês, sobre o mesmo conjunto de dados:

- **Receitas, despesas e parcelas** do mês: as linhas do livro-razão com data no mês (cada parcela no mês dela, [ADR 0025](0025-cartao-de-credito-e-compras-parceladas.md)), mais os planejados pendentes com data no mês. Transferências, inclusive o pagamento da fatura, não contam.
- **Patrimônio no fim do mês:** a soma dos saldos com o que foi lançado até o fim do mês, mais os planejados pendentes até lá. É o mesmo "saldo total" da visão geral; não se prevê de qual conta sai cada fatura. Como as parcelas futuras já estão no saldo da conta (ADR 0020), elas descem o patrimônio no mês de cada uma.
- **Fatura do cartão:** a soma das compras do cartão pelo mês da fatura, conforme o dia de fechamento, como em `GET /accounts/{id}/invoices`.
- **Reserva em meses:** N × a despesa média dos 12 meses a partir do primeiro mês avaliado. (Substituído pela [ADR 0030](0030-reserva-de-emergencia-e-metas-de-poupanca.md): a reserva passa a usar as contas marcadas como reserva e o gasto médio dos 6 meses anteriores de cada mês.) Assim o limite de um mês é o mesmo na visão geral (que pede 1 mês) e na projeção (que pede 12).
- A taxa de poupança e o peso das parcelas usam a receita do próprio mês.
- Um critério passa no mês quando todos os seus itens passam (nos critérios de meta, um item por meta).

### Projeção

`GET /api/v1/analysis/projection?from=YYYY-MM&months=N&timeZone=` devolve, para cada mês (de 1 a 24, padrão 12, a partir do atual), as receitas, despesas, sobra, parcelas, patrimônio no fim do mês e o resultado de cada critério, com o valor encontrado e o limite de cada item.

### Simulador

`POST /api/v1/analysis/simulation?timeZone=` recebe uma compra (valor total, preço à vista opcional, local, categoria de despesa, data e "testar até N parcelas") e devolve uma opção para cada número de parcelas de 1 a N. **Nada é gravado.**

- A compra é dividida como uma compra parcelada de verdade (centavos que sobram na primeira parcela) e somada aos dados.
- Os meses avaliados vão do atual até o maior entre 12 meses à frente e a última parcela da maior opção.
- Parcelas só no cartão; fora dele, só 1x. A data vai do mês atual até 11 meses à frente; até 24 parcelas.
- O **preço à vista**, se informado, vale para 1x.
- **Falhas novas:** cada opção é comparada com a situação sem a compra. Uma falha que já existia (mesmo mês, critério e item) não conta contra a opção, e é mostrada à parte. Sem isso, um mês que já falha descartaria todas as opções e não haveria recomendação.
- Uma opção é **descartada** se tem uma falha nova num critério obrigatório.
- **Recomendação:** entre as não descartadas, a que tem menos falhas novas em desejáveis; no empate, a de menos parcelas. Se todas forem descartadas, não há recomendação, e a tela mostra o que falha em cada uma.
- Cada opção traz também o menor patrimônio do período e o mês dele.

### Telas

- **Simulador** (nova seção, "Simulador de parcelas"): o simulador à esquerda e os critérios à direita (no celular, por último), porque são eles que decidem a recomendação. Cada opção mostra a parcela, o menor patrimônio e a situação (recomendada, cumpre tudo, desejáveis que falham, descartada); clicar mostra as falhas novas.
- **Análise financeira** (nova seção): a projeção dos 12 meses. Cada mês mostra a sobra, o patrimônio e quantos critérios falham de cada peso; clicar abre as contas e cada critério. Um botão leva aos critérios, no Simulador. O que mais entra nesta tela ainda será discutido.
- **Visão geral:** o bloco **Critérios do mês** com o resultado no mês escolhido. Some quando não há critérios.
- Gravar um critério, um lançamento ou um planejado recarrega a projeção e refaz a última simulação.

## Alternativas descartadas

- **Fórmulas livres** ("receitas − despesas > 10% de X"). Difíceis de validar, de ler e de explicar na tela; os tipos prontos cobrem os critérios escolhidos.
- **Pesos numéricos** (de 1 a 10, somados numa nota). Uma nota é difícil de interpretar; obrigatório e desejável dizem o que acontece com a opção.
- **Recomendar o menor número de parcelas que cumpre os obrigatórios**, como no rascunho. Desconsidera os desejáveis quando há várias opções válidas; contar as falhas desejáveis primeiro favorece a opção mais saudável, e o empate fica com a de menos parcelas.
- **Contar todas as falhas, inclusive as que já existiam.** Um mês já negativo descartaria todas as opções, sem dizer qual é melhor.
- **Prever o saldo de cada conta**, com o pagamento da fatura saindo da conta do banco. Exigiria escolher a conta e o dia de cada pagamento; o patrimônio total responde à pergunta do usuário sem isso.
- **Reserva em meses pela despesa média dos meses pedidos.** O mesmo mês teria limites diferentes na visão geral e na projeção.
- **Critérios com vigência por mês**, como as metas. Os critérios são regras de saúde financeira que valem sempre; o que varia mês a mês já está nas metas, que os critérios de meta usam.
- **Simulador, projeção e critérios numa tela só.** Foi a primeira versão, antes do merge; o usuário achou a tela carregada e pediu duas.
- **Guardar as simulações.** Não foi pedido; a compra, quando feita, é lançada como qualquer outra.
- **Juros no parcelamento.** O usuário compra sem juros; o preço à vista com desconto cobre a diferença mais comum.

## Consequências

- O usuário vê, antes de comprar, em quantas parcelas a compra cabe nas suas regras e por quê, e acompanha mês a mês a saúde das contas.
- Projeção e simulação calculam tudo sob demanda, com uma consulta às linhas do livro-razão na janela e o cálculo dos planejados; sem tabelas de cache.
- A projeção depende dos planejados: quem não cadastra o salário vê meses futuros só com despesas.
- O simulador avalia até 24 opções, cada uma sobre até 24 meses; o custo é de memória, numa só leitura do banco.
- Novos tipos de critério exigem código (enum, validação, motor e tela) e uma nova migração para a lista do `CHECK`.
