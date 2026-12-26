# ADR 0038: Metas no lugar dos critérios

- Status: Adotada; substitui os critérios da [ADR 0028](0028-criterios-projecao-e-simulacao.md) e altera a recomendação do simulador da [ADR 0037](0037-saldo-disponivel-reserva-e-investido.md). O período avaliado mudou na [ADR 0039](0039-meses-sem-renda.md)

## Contexto

O simulador e a projeção avaliavam **critérios**: regras à parte, cada uma obrigatória ou desejável. Com as metas de poupança e de reserva ([ADR 0030](0030-reserva-de-emergencia-e-metas-de-poupanca.md)) e o saldo disponível ([ADR 0037](0037-saldo-disponivel-reserva-e-investido.md)), o usuário notou que as metas já representam o objetivo dos critérios. A comparação:

| Critério | O que fica no lugar |
|----------|---------------------|
| Metas de gasto por categoria, de gasto total e de receita | As próprias metas: o critério só as repetia |
| Taxa de poupança | A meta de poupança, pelo que cabe guardar, e não pelo que sobra |
| Reserva mínima | A meta de reserva e a regra de nunca recomendar o que usa a reserva |
| Sobra mínima | Em parte, a meta de poupança; um mês negativo aparece no Planejamento |
| Peso das parcelas | Nada específico; a meta de gasto total já soma as parcelas de cada mês |
| Teto da fatura | Nada específico; a meta de gasto total, ou a de uma categoria usada só no cartão |

## Decisão

### As metas no motor

O `AnalysisEngine` avalia em cada mês as metas que valem nele:

- **Gasto e receita:** o lançado mais os planejados pendentes do período. Uma meta anual compara o ano inteiro.
- **Poupança:** todas as metas de poupança juntas, como na previsão da ADR 0037. Do mês atual em diante, é cumprida quando o que falta guardar cabe no disponível; num mês encerrado, quando foi guardado (sem contas de reserva, quando sobrou).
- **Reserva:** a reserva no fim do mês, com o que a previsão manda para ela.

### Recomendação do simulador

1. Uma opção que só cabe usando a reserva ou os investimentos **nunca** é recomendada. Se todas forem assim, não há recomendação.
2. Entre as outras, vence a que faz descumprir **menos metas**; no empate, a de menos parcelas.

- Conta uma meta por mês; uma anual conta uma vez por ano, porque se repete em todos os meses dele.
- Só contam as metas que a compra faz descumprir. As que já não seriam cumpridas sem ela aparecem à parte.
- A **reserva incompleta não conta**. Ela é formada aos poucos, e qualquer compra aumenta o gasto médio que define o alvo: contaria contra todas as opções.
- Sem metas, a recomendação só olha o disponível, e a tela diz isso.

### Telas

- **Simulador:** as metas do mês ficam no lugar dos critérios, com um atalho para o Planejamento.
- **Análise financeira:** fica só com os indicadores. O bloco Projeção sai, a pedido do usuário, porque a evolução do patrimônio já está nos gráficos do Planejamento ([ADR 0034](0034-grafico-e-lista-mensal-no-planejamento.md)).
- **Visão geral:** o bloco "Critérios do mês" sai; o bloco Metas já mostra o progresso.

### API e banco

- Saem as rotas `/api/v1/criteria`. Na projeção, `checks` vira `goals`; na simulação, as falhas viram `brokenGoals` e `alreadyBrokenGoals`, e entra `hasGoals`. Os `goals` da projeção alimentam o simulador; nenhuma tela os mostra hoje.
- A tabela `criteria` **fica no banco, sem uso**. Assim, voltar à versão anterior não perde nada, e a versão antiga da API continua funcionando durante a publicação. Uma migração futura pode apagá-la.

## Alternativas descartadas

- **Manter os dois.** O usuário configuraria o mesmo objetivo em dois lugares, com resultados que podiam divergir.
- **Apagar os critérios sem ligar as metas ao simulador.** Ele só via as metas pelos critérios; sem eles, recomendaria quase sempre 1x.
- **Dar um peso a cada meta** (obrigatória ou desejável). Traria de volta a configuração que se quer tirar. A única regra fixa é não usar a reserva.
- **Um tipo de meta para a fatura do cartão.** O usuário prefere uma meta de gasto numa categoria. Ela soma pela categoria e pelo mês da compra, não pelo cartão nem pelo fechamento: compras do cartão em outras categorias ficam fora dela.

## Consequências

- Há um lugar só para dizer o que se quer: as metas, no Planejamento.
- Quem usava "sobra mínima", "peso das parcelas" ou "teto da fatura" perde esses limites específicos.
- Quem não tem metas recebe uma recomendação mais simples, só pelo disponível.
- As metas que não seriam cumpridas em cada mês futuro deixam de aparecer numa lista; o Planejamento mostra as do mês escolhido.
- Durante a publicação, o Simulador pode dar erro até o site e a API ficarem na mesma versão.
