# ADR 0042: Reembolso de compras no cartão

- Status: Adotada
- Acrescenta um tipo de movimentação ao livro-razão da [ADR 0020](0020-livro-razao.md) e corrige as faturas da [ADR 0025](0025-cartao-de-credito-e-compras-parceladas.md).

## Contexto

O usuário costuma pedir reembolso, total ou parcial, de compras no cartão. Lançar o que volta como receita infla os dois totais: a compra continua como despesa, e o reembolso não é renda.

As escolhas do usuário:

1. O que foi reembolsado não conta como despesa, e o reembolso não conta como receita.
2. O desconto fica no mês da compra, mesmo quando o reembolso vem depois.
3. A compra que espera um reembolso leva uma etiqueta na própria linha, em Transações.

## Decisão

- **O reembolso é uma movimentação de tipo novo, `REEMBOLSO`**, com uma linha positiva onde o dinheiro entrou: no próprio cartão (estorno na fatura) ou em outra conta. `refund_of_id` o liga à compra. Ele não tem categoria, não é editado e fica fora de receitas e despesas pelo próprio tipo.
- **Cada linha de despesa guarda quanto dela foi reembolsado** (`ledger_entries.refunded`), e toda soma de despesas o desconta: resumos, categorias, metas, calendário e análise. O saldo segue as linhas: a compra sai inteira na data dela, e o reembolso entra na dele.
- **Numa compra parcelada, o valor se divide entre todas as parcelas**, na proporção de cada uma, inclusive as futuras. Os centavos que sobram vão para as primeiras. A divisão é refeita a cada reembolso, exclusão ou edição.
- Uma compra aceita vários reembolsos, até o valor dela e nunca com data anterior (`400`). Só despesas no cartão têm reembolso.
- **A compra com reembolsos pode ser editada**, desde que continue no cartão, não valha menos que o reembolsado e não passe para depois do primeiro reembolso. Para excluí-la, é preciso excluir os reembolsos antes (`409`).
- **"Aguardando reembolso"** guarda na compra o total que deve ter voltado (`refund_expected`). A etiqueta aparece enquanto o reembolsado não chega a ele, sai sozinha quando chega e volta se o reembolso for excluído. Ela não muda total nenhum, porque o pedido pode ser negado.
- **O crédito que sobra numa fatura paga as seguintes.** Antes, uma fatura com mais estornos que compras perdia a diferença, e as faturas das parcelas seguintes a cobrariam de novo.

## Alternativas descartadas

- **Uma receita ignorada nos totais:** cada soma precisaria da exceção, e a despesa continuaria inteira.
- **Uma despesa negativa na data do reembolso:** preservaria os meses passados, mas deixaria o gasto de uma categoria negativo quando a compra é de outro mês.
- **Diminuir o valor da compra:** perderia o valor cobrado na fatura e quando e onde o dinheiro voltou.
- **Descontar o esperado antes de ele chegar:** o gasto apareceria menor do que é se o pedido fosse negado.

## Consequências

- Um reembolso muda os totais e as metas de meses que já passaram.
- Em Contas, com um reembolso de compra de outro mês, entradas, saídas e transferências não somam a variação do saldo. A API passa a devolver a variação pronta (`changeCents`).
- Uma compra parcelada reembolsada de uma vez no cartão deixa crédito nele até as parcelas chegarem.
- Reembolsos de compras fora do cartão ficam fora desta decisão.

## Referências

- Migração: `backend/src/main/resources/db/migration/V19__refunds.sql`
- Regras e rotas: `RefundService` e `RefundController`
- Telas: `frontend/src/features/refunds/` e a lista de Transações
- Testes: `RefundIntegrationTest` e `refunds.test.tsx`
