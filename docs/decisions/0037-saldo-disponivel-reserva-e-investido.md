# ADR 0037: Saldo disponível, reserva e investido

- Status: Adotada; a marca `countsAsAvailable` virou o tratamento da conta na [ADR 0043](0043-tratamento-das-contas.md); o critério de reserva mínima saiu e a recomendação do simulador mudou na [ADR 0038](0038-metas-no-lugar-dos-criterios.md); nos meses sem renda, a previsão não guarda nada e usa a reserva ([ADR 0039](0039-meses-sem-renda.md))

## Contexto

A [ADR 0030](0030-reserva-de-emergencia-e-metas-de-poupanca.md) marcou as contas da reserva de emergência, mas manteve o saldo delas no saldo total. O usuário viu a reserva somada ao saldo e pediu que ela saísse, porque é um dinheiro que não pode ser mexido. O simulador tinha o mesmo problema: podia recomendar uma compra que só cabe usando a reserva, porque nenhum critério compara a compra com o que se pode gastar.

As escolhas do usuário:

1. Um investimento só conta como disponível se ele indicar, porque pode não ter liquidez diária.
2. A previsão supõe que ele guarda a meta de poupança todo mês.
3. Com a reserva completa, o que se guarda passa a ir para os investimentos. A transferência é sempre feita e lançada por ele.

## Decisão

### As três partes do patrimônio

| Parte | Contas |
|-------|--------|
| **Disponível** | espécie, bancos, cartões (a dívida desconta) e investimentos marcados com `countsAsAvailable` |
| **Reserva** | as contas com `emergencyReserve`, mesmo com liquidez diária |
| **Investido** | os outros investimentos |

- A migração **V16** cria `counts_as_available`, falsa por padrão, com um `CHECK`: só um investimento que não é reserva pode marcá-la (`400` na API). Marcar a conta como reserva desliga a opção.
- O **patrimônio** é a soma das três, o antigo saldo total. Guardar dinheiro muda a divisão, não o patrimônio.
- O menu, a Visão geral e Contas destacam o disponível e mostram as outras partes ao lado. Sem nenhuma conta fora do disponível, mostram um número só. O gráfico da Visão geral omite os meses em que patrimônio e disponível são zero, para não começar com um trecho vazio.
- `GET /api/v1/summary/balance-history` devolve as três partes em cada mês. As marcas não guardam data: uma conta marcada hoje conta como reserva também nos meses passados.

### Previsão

Em `GET /api/v1/analysis/projection`, do mês atual em diante:

1. O que falta da meta de poupança do mês (o alvo menos o já guardado) sai do disponível. É só uma suposição: nenhum lançamento é criado.
2. Vai para a reserva até ela alcançar a meta de reserva do mês; o resto vai para o investido. Sem meta de reserva, tudo vai para a reserva.
3. Só se guarda o que cabe no disponível. O que não cabe aparece em `missingSavingsCents`, com aviso na tela, e não passa para o mês seguinte. Assim, um disponível negativo sempre vem das despesas.

- Num mês encerrado, valem os saldos lançados: o que não foi transferido continua no disponível.
- O critério de reserva mínima usa a mesma reserva da previsão, para a tela não mostrar dois valores.

### Meta de poupança

- Com a reserva completa (o saldo lançado alcança a meta de reserva do mês), as transferências para o investido também contam como guardado. O progresso traz `reserveComplete`, e a tela sugere mudar o destino.
- Receitas que caem direto na reserva ou no investido, como rendimentos, saem da base do percentual: já estão guardadas.

### Simulador

- Mostra o menor disponível de cada opção, no lugar do menor patrimônio, que fica nos detalhes.
- `usesReserve`: a compra sai de uma conta fora do disponível, ou deixa o disponível negativo (ou mais negativo do que já ficaria). A recomendação prefere opções sem esse aviso, mas não descarta as outras.
- `savingsCutCents`: quanto se guardaria a menos por causa da compra.

### Calendário

Receitas e despesas em contas fora do disponível aparecem no dia (`OUTSIDE_INCOME` e `OUTSIDE_EXPENSE`), mas não entram no limite, nas médias nem na economia da [ADR 0036](0036-calendario-de-limite-diario.md).

## Alternativas descartadas

- **Tirar a reserva também do patrimônio:** ela continua sendo do usuário, e o Planejamento existe para mostrar se o patrimônio cresce.
- **Contar todo investimento como disponível:** um título que só vence em anos não paga uma despesa de amanhã. Errar para menos é mais seguro.
- **Contar o investido como guardado sempre:** antes de a reserva completar, a meta serve para formá-la.
- **Deixar a meta que não cabe tornar o disponível negativo:** esconderia se o problema é a meta ou a despesa.
- **Lançar a transferência automaticamente:** o Finno registra o que aconteceu no banco, não move dinheiro.
- **Guardar desde quando a conta é reserva:** exigiria um histórico de marcas para um ganho pequeno.

## Consequências

- Ao publicar, o disponível de quem tem investimentos cai até marcar os que têm liquidez.
- Pagar uma emergência direto pela conta da reserva não mexe no limite do calendário. Transferir para o banco e pagar de lá conta como gasto do dia.
- Um investimento marcado como disponível não conta como guardado, porque o dinheiro continua disponível.
- O critério de reserva mínima do mês atual já inclui o que falta guardar no mês; o cartão da Visão geral mostra a reserva de hoje.
