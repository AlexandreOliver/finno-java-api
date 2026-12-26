# ADR 0036: Calendário de limite diário

- Status: Adotada; a reserva e os investimentos saíram da conta pela [ADR 0037](0037-saldo-disponivel-reserva-e-investido.md)

## Contexto

O usuário quer ver num calendário a receita média e o gasto médio de cada dia, e quanto pode gastar por dia sem perder a economia do mês: se guardar 30% do que recebe por dia, guarda 30% no mês. O Finno só mostrava somas mensais.

A conta simples (receita × 70% ÷ dias) tem dois problemas: o aluguel estoura o limite do dia em que é pago, e um limite fixo não diz o que fazer depois de um dia acima dele. O usuário viu as opções num protótipo e escolheu o **limite que se ajusta**, com as contas fixas e as parcelas separadas antes.

## Decisão

### A conta

1. **Receitas do mês:** as lançadas mais as planejadas pendentes.
2. **Economia:** o alvo da meta de Poupança do mês ([ADR 0030](0030-reserva-de-emergencia-e-metas-de-poupanca.md)), em percentual ou valor. Com meta do total e metas por categoria ao mesmo tempo, vale o maior entre a do total e a soma das de categorias, porque elas se sobrepõem. Sem meta, é zero e a tela sugere criar uma.
3. **Contas separadas:** as despesas planejadas do mês ([ADR 0026](0026-receitas-e-despesas-planejadas.md)), pendentes ou lançadas pelo planejado (pelo valor lançado), e todas as parcelas de compras parceladas que caem no mês, inclusive a primeira.
4. **Livre para o dia a dia:** 1 − 2 − 3. Dividido pelos dias do mês, é o limite inicial.
5. **Limite de um dia:** o livre menos o gasto do dia a dia dos dias anteriores, dividido pelos dias que faltam, contando o próprio. Os dias futuros têm todos o mesmo limite, com o gasto até hoje. Nunca é negativo, e as frações de centavo são descartadas.

- Divide por **todos os dias** do mês, e não só pelos trabalhados, porque também se gasta nas folgas.
- Compra à vista no cartão conta no dia da compra; o pagamento da fatura é uma transferência e não conta. Parcelas contam no mês de cada uma, como na [ADR 0025](0025-cartao-de-credito-e-compras-parceladas.md).
- O **gasto médio** divide o gasto do dia a dia pelos dias já passados, contando hoje. A **economia no ritmo atual** supõe que essa média continue até o fim do mês.

### Rota `GET /api/v1/daily-budget?month=&timeZone=`

Responde os totais da conta, as médias e cada dia com `limitCents`, `spentCents`, `committedCents` e os lançamentos (`INCOME`, `DAILY` ou `COMMITTED`). O mês é obrigatório; mês ausente ou fuso inválido responde `400`. Num mês futuro, `averageSpentCents` e `projectedSavingsCents` são nulos. Tudo é calculado sob demanda, sem tabela nem migração.

### A tela

Uma seção própria no menu, **Calendário**: quatro indicadores, a grade do mês (semana a partir do domingo), o dia escolhido com o efeito nos próximos e os lançamentos, e a conta linha a linha. No celular, a grade mostra reais inteiros. O percentual e as contas se mudam no Planejamento.

## Alternativas descartadas

- **Limite igual todo dia:** não mostra como recuperar depois de um dia acima.
- **Tudo contar no dia:** o dia do aluguel sempre estoura, e o limite dos outros parece maior do que é.
- **Dividir só pelos dias trabalhados:** as folgas ficariam com limite zero.
- **Um percentual próprio do calendário:** repetiria a meta de Poupança e poderia divergir dela.
- **Pôr o calendário no Planejamento:** aquela tela mostra como o patrimônio evolui nos próximos meses; o calendário é de uso diário.

## Consequências

- O limite depende de as contas fixas e o salário estarem no Planejamento. Uma conta fixa lançada à mão, fora do planejado, conta como gasto do dia.
- Um gasto variável planejado, como "Mercado", é separado inteiro; lançamentos avulsos de mercado contam à parte, no limite do dia.
- Os limites dos dias passados são recalculados com os dados de agora: uma receita ou conta nova no mês muda também o que eles mostram.
- Excluir um planejado mantém os lançamentos dele, que passam a contar como gasto do dia.
- A economia do calendário é o que sobra do mês, não o que foi transferido para a reserva; a meta de Poupança continua medindo a transferência.
