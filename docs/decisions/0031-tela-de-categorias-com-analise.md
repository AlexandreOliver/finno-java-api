# ADR 0031: Tela de Categorias com análise por categoria

- Status: Adotada

## Contexto

O usuário quer ver o gasto médio de cada categoria, no mês e no ano, de preferência com gráficos, sem carregar a Visão geral, que deve ficar com o que é geral. A tela de Categorias só listava e cadastrava categorias. A Visão geral já tinha "Despesas por categoria" em barras, mas listava todas as categorias e esticava o card.

Os indicadores da [ADR 0030](0030-reserva-de-emergencia-e-metas-de-poupanca.md) (`GET /api/v1/statistics`) são do total, não por categoria, e `GET /api/v1/summary/categories` traz um mês só. Montar 24 meses no navegador exigiria 24 chamadas.

## Decisão

### Rota `GET /api/v1/statistics/categories?year=&type=&timeZone=`

- Responde, para cada categoria com lançamentos, os **24 valores mensais** de janeiro do ano anterior a dezembro do ano pedido, em centavos positivos. Uma consulta agrupa as linhas do livro-razão ([ADR 0020](0020-livro-razao.md)) por categoria, ano e mês; parcelas de cartão contam no mês de cada parcela ([ADR 0025](0025-cartao-de-credito-e-compras-parceladas.md)) e transferências não entram.
- `type` é `SAIDA` (padrão) ou `ENTRADA`; `year` é o atual no fuso, por padrão, e precisa estar entre 2000 e 2100 (`400`). Fuso inválido também responde `400`.
- Traz também `currentMonth` (o mês de hoje no fuso) e `firstMonth` (o mês da conta aberta primeiro), para o frontend saber quais meses estão completos.
- As categorias vêm do maior total no ano para o menor. Categorias sem lançamentos não vêm; a tela as completa com zero.

As médias ficam no frontend: são simples sobre a série, e mudar de mês não pede outra chamada.

### Regras das médias

- A **média de 6 meses** de um mês usa os 6 meses **anteriores** a ele, sem contar o próprio mês. A de 12 meses, os 12 anteriores.
- Só entram meses **completos** (antes do mês de hoje) e a partir da primeira conta. Com menos meses que o pedido, a média usa os que houver e a tela avisa ("só 2 meses completos"); sem nenhum, mostra "—".
- No modo **Ano**, a comparação é com o **total do ano anterior**, e a média mensal do ano divide o total pelos meses já iniciados do ano (a partir da primeira conta).
- A diferença fica vermelha quando a despesa sobe ou a receita cai, verde no contrário, e cinza abaixo de 5% ou sem base.

### A tela

- No alto: Despesas | Receitas (despesas por padrão), Mês | Ano, o navegador de mês ou de ano e "Nova categoria", que abre o formulário no painel lateral.
- Uma faixa com o total do período, a base de comparação e a diferença.
- À esquerda, o **ranking** das categorias do tipo: valor, diferença, uma barra na cor da categoria com um traço na média e uma linha com a média e a fatia do período.
- À direita (no celular, abaixo), a **categoria escolhida**: colunas mês a mês do ano com a linha tracejada da média, os números (período, médias de 6 e 12 meses, total no ano e no anterior, variação), a meta mensal da categoria, quando há, e os maiores lançamentos do período, com o atalho "Ver em Transações" já filtrado pela categoria e pelo mês (ou pelo período todo, no modo Ano).
- Excluir sai da lista e vai para a categoria escolhida, com confirmação; continua valendo só para as do usuário sem uso ([ADR 0008](0008-categorias-do-sistema-e-do-usuario.md)).

### Visão geral

"Despesas por categoria" mostra as **10 maiores** e soma as demais numa linha "Outros (N)", para o card não crescer; a análise detalhada fica na tela de Categorias.

## Alternativas descartadas

- **Uma tela nova de análise por categoria.** Seriam duas telas sobre o mesmo assunto; a de Categorias tinha pouco conteúdo e o cadastro cabe num painel lateral.
- **Pôr a análise na Visão geral.** O usuário quer a Visão geral com o que é geral.
- **Calcular as médias na API.** Prenderia a regra a uma rota e pediria nova chamada a cada mês; a série de 24 meses já basta para os dois modos.
- **Média incluindo o mês corrente.** O mês incompleto puxaria a média para baixo.

## Consequências

- Uma chamada por ano e tipo serve a tela inteira; os lançamentos da categoria e as metas do mês vêm das rotas que já existiam.
- Os números consideram só o que foi lançado; planejados pendentes não entram.
- Nenhuma migração.
