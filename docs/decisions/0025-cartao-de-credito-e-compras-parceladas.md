# ADR 0025: Cartão de crédito e compras parceladas

- Status: Adotada

## Contexto

O Finno registrava dinheiro em espécie e em bancos ([ADR 0009](0009-contas-como-locais-de-dinheiro.md)). Faltava o cartão de crédito, com compras parceladas, para lançar compras já feitas e acompanhar as faturas. O livro-razão ([ADR 0020](0020-livro-razao.md)) foi adotado já pensando nisso: uma movimentação pode ter várias linhas na mesma conta, em datas diferentes.

Decisões tomadas com o usuário:

- cada parcela conta como despesa no mês dela, e não a compra inteira no mês da compra;
- sem juros e sem pagamento parcial de fatura: a fatura é paga por inteiro com uma transferência;
- cada cartão tem um dia de fechamento e um dia de vencimento (o primeiro cartão: fecha dia 6, vence dia 13).

## Decisão

### Cartão como tipo de conta

- `AccountType` ganha `CREDIT_CARD`. A V9 cria em `accounts` as colunas `closing_day` e `due_day` (1 a 31), obrigatórias no cartão e vazias nos outros tipos (`chk_accounts_card_days`). O cartão pode ter instituição.
- Num mês mais curto, o dia vira o último dia do mês (dia 31 em fevereiro é dia 28 ou 29).
- O saldo do cartão é negativo: é o que se deve. O saldo inicial negativo é uma dívida de antes da abertura; no formulário ele é digitado como positivo ("Valor devido na abertura").
- Os dias podem ser editados; o tipo continua sem mudar ([ADR 0015](0015-edicao-e-exclusao-de-contas.md)).

### Compra parcelada

- `POST` e `PUT /api/v1/transactions` aceitam `installments` (1 a 48; ausente é 1). Mais de uma parcela só vale para despesa (`SAIDA`) num cartão, com pelo menos R$ 0,01 por parcela.
- A compra é uma movimentação, com o valor total no cabeçalho, e uma linha por parcela no cartão. A parcela *k* (a partir de 0) fica na data da compra mais *k* meses, com o dia ajustado ao fim do mês quando preciso (31/10 → 30/11 → 31/12). Os centavos que sobram da divisão vão para a primeira parcela.
- Editar ou excluir qualquer parcela vale para a compra inteira: a edição desfaz as linhas antigas e grava as novas.
- A data da compra continua não podendo ser futura; só as parcelas seguintes ficam em meses futuros. Isso muda a regra anterior de "uma linha por receita ou despesa, nunca no futuro".

### Parcelas de meses futuros

- O saldo guardado da conta continua sendo o saldo inicial mais todas as linhas, inclusive as futuras, para que a invariante do livro-razão siga valendo.
- O saldo mostrado (`balanceCents`, nas contas e no resumo mensal) desconta as linhas de meses seguintes ao mês corrente; o campo novo `upcomingCents` traz essa soma. "Mês corrente" é calculado no fuso de cada movimentação.
- Os totais mensais (receitas, despesas e despesas por categoria) passam a somar as linhas do livro-razão pela data de cada linha, em vez dos cabeçalhos. Para receitas e despesas sem parcelas o resultado é o mesmo.
- `GET /api/v1/movements` lista uma linha por item: cada parcela é um item, com o id da compra e o campo `installment` (`number`, `count`, `totalAmountCents`, `purchasedAt`); a transferência aparece uma vez, pela linha de origem. A lista nunca passa do fim do mês corrente, então as parcelas futuras ficam de fora até o mês delas.
- Os históricos de saldo já partiam do saldo guardado e subtraíam as mudanças posteriores, então continuam corretos sem mudança.

### Faturas calculadas

- `GET /api/v1/accounts/{id}/invoices?timeZone=` calcula as faturas a partir das linhas do cartão; nada é guardado.
- Uma linha cai na fatura do mês dela se for antes do dia de fechamento desse mês; no dia do fechamento ou depois, cai na do mês seguinte.
- O vencimento fica no mesmo mês do fechamento quando o dia de vencimento é maior que o de fechamento, e no mês seguinte caso contrário.
- Entram na fatura as linhas do cartão que não são transferências recebidas: parcelas, compras à vista, estornos (receita no cartão, com valor negativo) e transferências que saem do cartão. O saldo inicial negativo entra como item da fatura em que cai a data de abertura.
- Pagamentos são as transferências recebidas pelo cartão (e um saldo inicial positivo). Eles quitam as faturas da mais antiga para a mais nova.
- Situação no dia de hoje, no fuso informado: `OPEN` para a primeira fatura que fecha depois de hoje; `FUTURE` para as seguintes; entre as fechadas, `PAID` se os pagamentos cobrem o total, `OVERDUE` se o vencimento já passou, e `CLOSED` se ainda não.
- A resposta traz as faturas pagas dos últimos 12 meses, todas as não pagas e as futuras.

### Pagamento da fatura

Pagar é uma transferência de outra conta para o cartão, pela rota que já existia. Não conta como despesa: as compras já contaram, cada parcela no seu mês. Na tela de Contas, o botão **Pagar fatura** abre a transferência já preenchida com o cartão, o valor que falta e a descrição.

## Alternativas descartadas

- **Compra inteira como despesa no mês da compra.** Simples, mas o usuário quer ver o peso de cada parcela no mês em que ela é cobrada.
- **Uma movimentação por parcela.** Editar ou excluir a compra exigiria mexer em várias movimentações e manter um vínculo entre elas; com várias linhas numa movimentação, o livro-razão já resolve.
- **Guardar as faturas numa tabela.** Toda edição de compra ou pagamento teria de recalcular e manter a tabela em dia. Calcular sob demanda segue o mesmo caminho dos resumos ([ADR 0013](0013-resumos-calculados-sob-demanda.md)) e o volume de linhas de um cartão é pequeno.
- **Gravar só as parcelas até o mês corrente e criar as seguintes mês a mês.** Exigiria uma tarefa agendada e deixaria o saldo guardado sem as parcelas que já são devidas.
- **Pagamento como tipo próprio de movimentação.** A transferência já tem o efeito certo (sai do banco, entra no cartão, não é despesa).

## Consequências

- O saldo mostrado de um cartão é o que se deve até o mês corrente; o total da tela de Contas e o saldo total descontam esse valor.
- Quem lançar compras feitas antes de hoje verá as parcelas passadas nos meses delas; as faturas já pagas fora do Finno aparecem como vencidas até que se lance a transferência de pagamento de cada uma (com a data real do pagamento).
- Parcelas futuras não aparecem na lista de Transações nem nos totais até o mês delas; aparecem nas faturas futuras e em "Parcelas dos próximos meses".
- Uma consulta a mais por tela de Contas com cartão em foco. A conta das faturas é feita em memória com as linhas de um só cartão.
- Juros, pagamento parcial e limite do cartão ficam de fora; se vierem, precisarão de uma nova decisão.
