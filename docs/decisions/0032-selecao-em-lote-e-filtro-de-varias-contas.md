# ADR 0032: Seleção em lote e filtro de várias contas em Transações

- Status: Adotada

## Contexto

Na tela de Transações, o usuário quer marcar lançamentos para ver o subtotal só deles e excluí-los juntos, filtrar por mais de uma conta e ter o filtro de tipo como lista, igual aos demais. A API só aceitava uma conta em `GET /api/v1/movements`, e só há rotas para excluir um lançamento por vez.

## Decisão

### Seleção e subtotal

- Cada linha tem uma caixa de seleção, e o cabeçalho marca ou desmarca a página inteira.
- Com algo marcado, a faixa de totais passa a mostrar entradas, saídas e transferências **só dos marcados** e fica presa no alto ao rolar. Sem seleção, volta ao total do filtro.
- O subtotal é calculado no navegador. Uma parcela entra com o valor dela, não com o da compra ([ADR 0025](0025-cartao-de-credito-e-compras-parceladas.md)).
- A seleção vale entre as páginas do mesmo filtro. Mudar mês, busca ou qualquer filtro a limpa, para que nada fora do resultado atual seja excluído junto. Editar ou excluir um lançamento também o tira da seleção.

### Exclusão em lote

- Pede confirmação ([ADR 0006](0006-exclusao-de-movimentacoes.md)), com o número de lançamentos. Se houver parcelas, avisa que a compra é excluída inteira.
- O frontend chama `DELETE /transactions/{id}` ou `DELETE /transfers/{id}` para cada lançamento, um de cada vez, e recarrega os dados uma vez no fim. Parcelas da mesma compra geram uma chamada só.
- Uma falha não interrompe as demais: o que falhou continua marcado e a tela mostra o erro.

### Menu de cada linha

- Editar e excluir ficam num menu aberto pelo botão "⋮", para economizar espaço na linha. A confirmação da exclusão aparece no próprio menu e avisa quando ela vale para a compra parcelada inteira. Transferências só têm "Excluir".

### Várias contas

- `accountId` pode ser repetido (`?accountId=a&accountId=b`) e encontra lançamentos de **qualquer** uma das contas. Com um valor, funciona como antes; sem nenhum, não filtra.
- Uma transferência entre duas contas escolhidas aparece e é somada uma vez só ([ADR 0021](0021-saldo-por-conta-e-lista-unificada.md)).

## Alternativas descartadas

- **Uma busca por conta, juntada no navegador.** A paginação deixaria de ser da API e uma transferência entre as contas escolhidas contaria duas vezes nos totais.
- **Rota de exclusão em lote.** Tornaria a operação atômica, mas pede contrato e regras novos para um volume pequeno. Pode substituir as chamadas individuais se o volume crescer.
- **`<select multiple>` nativo.** Ocupa várias linhas e exige Ctrl no computador para marcar mais de uma opção.

## Consequências

- A exclusão em lote não é atômica: se a conexão cair no meio, parte dos lançamentos já terá sido excluída.
- Quem já envia um só `accountId` não precisa mudar nada.
- Nenhuma migração.
