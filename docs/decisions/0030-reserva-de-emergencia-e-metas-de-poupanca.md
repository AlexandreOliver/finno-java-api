# ADR 0030: Reserva de emergência, metas de poupança e indicadores

- Status: Adotada; o saldo total, a base da poupança e o critério de reserva mínima foram alterados pela [ADR 0037](0037-saldo-disponivel-reserva-e-investido.md); os critérios saíram na [ADR 0038](0038-metas-no-lugar-dos-criterios.md); os indicadores mudaram na [ADR 0040](0040-custo-fixo-e-custo-minimo.md)

## Contexto

O usuário quer guardar pelo menos 30% do salário, ou das receitas, todos os meses, para formar uma reserva de emergência que cubra 6 meses do seu gasto médio. As metas da [ADR 0027](0027-metas-de-gasto-e-receita.md) só medem gasto (teto) e receita (mínimo); os critérios da [ADR 0028](0028-criterios-projecao-e-simulacao.md) comparam o patrimônio inteiro com "N meses de despesa". Nenhum dos dois diz quanto foi **guardado** nem onde está a reserva.

As escolhas do usuário:

1. A base do percentual é escolhida por ele: todas as receitas ou uma categoria de receita, como Salário.
2. "Guardar" é **transferir** de fato para uma conta da reserva. Essa conta pode ser um CDB ou outro título; no Finno ela é só uma conta.
3. O gasto médio também é um indicador da análise financeira, mensal e anual, servido por uma rota nova, `/api/v1/statistics`. Na meta, ele usa 6 meses, a recomendação comum para reservas.
4. Os rendimentos são lançados à mão, de vez em quando, como receita numa categoria Rendimentos, na conta da reserva, porque variam muito entre títulos.

## Decisão

### Contas da reserva

- Novo tipo de conta **`INVESTMENT`** (Investimento), ao lado de `CASH`, `BANK` e `CREDIT_CARD`. Ele aceita instituição, como o banco.
- Nova opção **`emergencyReserve`** ("É reserva de emergência") em qualquer conta que não seja cartão (`400` no cartão). Uma conta corrente ou um investimento pode ser reserva; a liquidez é decisão do usuário, e a tela sugere um título com resgate rápido.
- A migração **V14** acrescenta o tipo ao `CHECK`, a coluna `emergency_reserve` (falsa por padrão) com um `CHECK` que proíbe a reserva no cartão.
- **Nenhuma categoria do sistema é criada para os rendimentos.** O usuário já tinha uma categoria personalizada "Rendimentos"; uma de sistema com o mesmo nome apareceria duas vezes nas listas, criando uma repetição que a API proíbe no cadastro (`409`), e a dele não poderia ser excluída por estar em uso. O cálculo não depende da categoria: rendimento é qualquer receita lançada numa conta da reserva.

### Metas de poupança e de reserva

O tipo da meta (`goals.kind`) passa a ter quatro valores (migração **V15**): `SAIDA`, `ENTRADA`, `SAVINGS` e `EMERGENCY_RESERVE`. O valor (`amount`) passa a ser opcional, e entram `percent` (1 a 100) e `months` (1 a 24). Um `CHECK` exige os parâmetros de cada tipo.

| Tipo | Parâmetros | Alvo do mês | Realizado |
|------|------------|-------------|-----------|
| `SAVINGS` (poupança) | só mensal; `categoryId` opcional (uma categoria de receita, a base); `amountCents` **ou** `percent` | o valor, ou `percent` × as receitas do mês na base (lançadas e planejadas pendentes), arredondado para cima | as transferências do mês para as contas da reserva, menos as que saíram delas |
| `EMERGENCY_RESERVE` (reserva) | só mensal; sem categoria; `amountCents` **ou** `months` | o valor, ou `months` × o gasto médio dos 6 meses anteriores | o saldo das contas da reserva no fim do mês |

- Poupança e reserva são **mínimos**, como a receita: `REACHED`, `ON_TRACK` (com os planejados alcança) ou `BELOW`.
- **Rendimentos não contam como guardado.** Eles são receita, não transferência: aumentam o saldo da reserva, e portanto a meta de reserva, mas não a de poupança. Transferências entre duas contas da reserva se anulam.
- Uma meta de reserva por mês (`409` "Já existe uma meta de reserva de emergência neste mês."). A poupança segue a regra da ADR 0027: uma por base e mês.
- **Previsão:** a meta de reserva traz `estimatedCompletion`, o mês em que o alvo seria alcançado no ritmo atual. O ritmo é o crescimento médio mensal da reserva nos meses completos anteriores (até 6, sem contar os meses antes da primeira conta). Sem crescimento, não há previsão.
- O progresso traz também `targetCents` (o alvo calculado), `baseCents` (a receita da base na poupança, o gasto médio na reserva) e `usesReserveAccounts`.

### Sem contas de reserva

Para não deixar as metas vazias antes de o usuário marcar uma conta:

- A poupança mede a **sobra do mês** (receitas − despesas), com os planejados pendentes como pendente.
- A reserva usa o **patrimônio total** no fim do mês.

A tela avisa quando a meta está nesse modo.

### Gasto médio

O gasto médio de um mês é a média das despesas dos **6 meses anteriores** a ele, sem contar o próprio mês. Meses já encerrados contam só o lançado; um mês futuro, na projeção, conta também os planejados pendentes. Meses antes da abertura da primeira conta não entram na média: no começo do uso, ela é feita com menos meses.

### Mudança no critério de reserva mínima

O critério `MIN_RESERVE` da ADR 0028 passa a comparar a **reserva** (o saldo das contas da reserva com os planejados pendentes nelas, ou o patrimônio sem contas de reserva) com o valor ou com N × o gasto médio dos 6 meses anteriores de **cada** mês avaliado. Antes ele comparava o patrimônio com N × a despesa média dos 12 meses a partir do primeiro mês avaliado. A nova regra é a mesma da meta de reserva, e o limite de um mês continua o mesmo na visão geral e na projeção, porque depende só dos meses anteriores a ele.

### Indicadores

`GET /api/v1/statistics?month=YYYY-MM&timeZone=` (o mês é opcional; padrão, o atual) devolve, em relação ao mês:

- gasto médio mensal dos 6 e dos 12 meses anteriores, com quantos meses entraram em cada média;
- receita média mensal e taxa de poupança média ((receitas − despesas) / receitas) dos 12 meses anteriores;
- gasto total dos 12 meses anteriores, do ano até o fim do mês e do ano anterior inteiro;
- a reserva no fim do mês e quantos meses do gasto médio de 6 meses ela cobre.

As médias usam só o lançado nos meses completos. A tela Análise financeira mostra esses indicadores acima da projeção.

## Alternativas descartadas

- **Rendimento automático** (uma taxa por conta, como 100% do CDI): descartado pelo usuário. Os títulos variam demais, e uma taxa errada distorceria a reserva sem aviso.
- **Contar os rendimentos como guardado:** a meta de poupança mede o hábito de separar parte da renda; os rendimentos já aparecem no saldo da reserva.
- **Medir a poupança sempre pela sobra do mês:** a sobra pode ficar parada na conta corrente e ser gasta depois. A transferência mostra o que de fato foi separado. A sobra fica só como reserva enquanto não há conta marcada.
- **Uma tabela nova para a reserva** ou para metas de poupança: o tipo de conta e a opção numa conta existente bastam, e as metas novas reaproveitam a vigência da ADR 0027.
- **Gasto médio de 12 meses na meta:** a recomendação comum para reservas usa a despesa recente; os 12 meses ficam como indicador.
- **Reescrever a ADR 0028:** ela descreve o que foi para produção; esta ADR registra a mudança, e a 0028 aponta para cá.

## Consequências

- O usuário marca a conta da reserva, transfere todo mês e lança os rendimentos à mão; a meta de poupança mostra quanto falta para os 30% e a de reserva, quando ela fica pronta.
- Quem ainda não tem uma categoria para os rendimentos cria a sua, em Categorias.
- O critério de reserva mínima pode passar ou falhar diferente de antes, porque agora usa a reserva e a média dos 6 meses anteriores.
- O gasto médio depende de meses completos: nos primeiros meses de uso ele usa menos meses, e a tela diz quantos.
- Contas de investimento entram no saldo total e no patrimônio como qualquer conta; a tela de contas mostra o total em investimentos à parte.
