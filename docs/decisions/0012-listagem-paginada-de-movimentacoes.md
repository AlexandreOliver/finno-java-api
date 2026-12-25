# ADR 0012: Listagem paginada e filtrada de movimentações

- Status: Substituida em parte pela [ADR 0023](0023-remocao-da-listagem-de-transacoes.md): a rota `GET /api/v1/transactions` foi removida, e estas regras de filtros, totais e paginação valem agora para `GET /api/v1/movements`.

## Contexto

`GET /api/v1/transactions` aceitava só `from` e `to` e devolvia, numa lista JSON, todas as movimentações do período. A tela de transações do frontend precisa de mais:

- filtrar por tipo, conta, categoria e por um trecho da descrição;
- mostrar no cabeçalho a quantidade e as somas de entradas e saídas do que está filtrado.

Sem filtros na API, o frontend teria de baixar o histórico inteiro e filtrar localmente, o que fica pesado à medida que o histórico cresce. Com paginação mas sem totais, o frontend só conseguiria somar a página que recebeu, e o cabeçalho mostraria valores errados.

## Decisão

- **A rota passa a devolver uma página, e não uma lista.** A resposta é `{ items, page, size, totalElements, totalPages, revenueCents, expenseCents }`.
- **Os totais valem para o filtro inteiro.** `totalElements`, `totalPages`, `revenueCents` e `expenseCents` são calculados numa consulta de agregação separada, com os mesmos filtros e sem paginação. As somas são `long`, porque a soma de muitas movimentações pode passar do limite de um inteiro de 32 bits.
- **Novos parâmetros, todos opcionais e combinados com "e":**
  - `type` (`ENTRADA` ou `SAIDA`);
  - `accountId`;
  - `categoryId`;
  - `q`, um trecho da descrição;
  - `page` (a partir de 0, padrão 0);
  - `size` (de 1 a 100, padrão 50).
- **Paginação por deslocamento (`page` e `size`), com ordem estável.** A ordem é `paidAt` decrescente e, nos empates, `id` decrescente. Assim a mesma movimentação não aparece em duas páginas nem fica de fora.
- **Busca textual simples.** Compara a descrição em minúsculas com `LIKE`. Espaços nas pontas e espaços repetidos são normalizados. `%` e `_` são escapados para valerem como texto. A busca tem no máximo 200 caracteres.
- **Conta ou categoria de outro usuário não geram erro.** O filtro sempre inclui o dono, então o resultado vem vazio. Responder `404` exigiria uma consulta extra e não traria nenhuma proteção a mais.
- **Página além da última** vem com `items` vazio e os mesmos totais. Nesse caso a API não executa a consulta de itens.
- **Parâmetros inválidos respondem `400`:** `page` negativa, `size` fora da faixa, `type` desconhecido, id que não é UUID, busca longa demais e período invertido.

## Alternativas descartadas

- **`Pageable` e `Page` do Spring Data.** A serialização de `Page` expõe detalhes internos (`pageable`, `sort`) e não comporta as somas. Além disso, `Pageable` aceitaria ordenações arbitrárias vindas da URL.
- **Paginação por cursor (keyset).** É mais eficiente em históricos muito longos e não se perturba com inserções entre uma página e outra. Em compensação, não permite pular direto para a página N nem calcular `totalPages`, que a tela usa. Pode ser adotada depois sem mudar os filtros.
- **Manter a lista e acrescentar só os filtros.** Continuaria devolvendo tudo de uma vez e não resolveria os totais.
- **Busca que ignora acentos (`unaccent`) ou busca textual completa do PostgreSQL.** Exigem uma extensão ou índices próprios. Ficam para quando a busca simples não bastar.

## Consequências

- O contrato muda de forma incompatível: quem esperava um array recebe um objeto. O cliente `fetchTransactions` do frontend foi atualizado. As telas ainda usam dados de exemplo e não foram afetadas.
- Cada chamada faz duas consultas, a de agregação e a da página. A agregação é necessária para os totais.
- A busca diferencia acentos: `cafe` não encontra `Café`.
- `LIKE '%…%'` não usa índice. Isso é aceitável para o volume de um usuário, mas deve ser revisto se a busca ficar lenta.

## Referências

- Contrato da rota: [entidade Transaction](../Entities/Transaction.md#consulta-pela-api)
- Código: `TransactionController`, `TransactionService.findPage` e `TransactionRepositoryImpl` em `backend/src/main/java/api/financas/`
- Testes: `backend/src/test/java/api/financas/TransactionServiceTest.java` e `frontend/src/features/transactions/api/transactionsApi.test.ts`
