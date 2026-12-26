# ADR 0035: Troca de categoria em lote

- Status: Adotada

## Contexto

O usuário quer trocar uma categoria genérica, como "Compras", por outras mais específicas, como "Roupas". Reclassificar os lançamentos antigos exigia editar um por vez. A tela de Transações já permitia marcar vários para somar e excluir ([ADR 0032](0032-selecao-em-lote-e-filtro-de-varias-contas.md)).

Subcategorias (Compras > Roupas) foram avaliadas no mesmo pedido e ficaram para depois: categorias diretas já mostram para onde o dinheiro foi, e a subcategoria só acrescentaria o total do grupo.

## Decisão

### Rota `PUT /api/v1/transactions/category`

- Recebe `transactionIds` (de 1 a 1000) e `categoryId`, e responde `204`.
- Muda **só a categoria**: valor, data, conta, parcelas e saldos ficam como estão.
- É atômica: ou todas mudam, ou nenhuma. Id inexistente, de outro usuário ou de transferência responde `404`, assim como categoria que o usuário não vê. Categoria de outro tipo responde `400` ([ADR 0008](0008-categorias-do-sistema-e-do-usuario.md)).

### Na tela

- Com lançamentos marcados, a faixa do subtotal oferece "Trocar categoria". Só com transferências marcadas, o botão não aparece, porque elas não têm categoria.
- A lista traz as categorias dos tipos marcados. A escolhida define o que muda: numa seleção com despesas e receitas, uma categoria de despesa muda só as despesas. Antes de confirmar, a tela diz quantos mudam e quantos ficam como estão.
- Uma compra parcelada muda inteira, com todas as parcelas ([ADR 0025](0025-cartao-de-credito-e-compras-parceladas.md)), e a tela avisa.
- O que mudou sai da seleção; o resto continua marcado. Se a troca falhar, nada muda e a seleção fica.

## Alternativas descartadas

- **Uma chamada de `PUT /transactions/{id}` por lançamento**, como na exclusão em lote. Refaz as linhas do livro-razão e os saldos sem necessidade, regrava valor e data que a tela pode ter desatualizados e pode parar no meio.
- **Bloquear seleções com receitas e despesas.** Obrigaria a desmarcar uma a uma depois de marcar a página inteira.
- **Trocar tudo o que está no filtro, sem marcar.** Atinge lançamentos que não estão à vista.

## Consequências

- Metas, gráficos e médias dos meses passados mudam junto, porque são calculados a partir dos lançamentos.
- Planejados e metas da categoria antiga não mudam. Para excluí-la, é preciso alterá-los antes.
- Não há desfazer: para voltar, marca-se e troca-se de novo.
- Nenhuma migração.
