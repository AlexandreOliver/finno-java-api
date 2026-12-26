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

- Com lançamentos marcados, a faixa do subtotal mostra "Trocar categoria" ao lado de "Excluir selecionadas". O botão abre o painel lateral ([ADR 0022](0022-tela-de-contas-e-painel-lateral.md)), com quantos lançamentos mudam, em que categorias estão hoje e o campo da nova.
- O botão só aparece quando todos os marcados são despesas ou todos são receitas. Numa seleção misturada, inclusive com transferências, ele some.
- Uma compra parcelada muda inteira, com todas as parcelas ([ADR 0025](0025-cartao-de-credito-e-compras-parceladas.md)), e o painel avisa.
- Depois da troca, a seleção é limpa. Se falhar, nada muda: o painel mostra o erro e a seleção fica.

## Alternativas descartadas

- **Uma chamada de `PUT /transactions/{id}` por lançamento**, como na exclusão em lote. Refaz as linhas do livro-razão e os saldos sem necessidade, regrava valor e data que a tela pode ter desatualizados e pode parar no meio.
- **Aceitar seleções misturadas**, mudando só os do tipo da categoria escolhida. Foi a primeira versão; o usuário preferiu não oferecer a troca nesse caso.
- **Escolher a categoria na própria faixa do subtotal.** Também foi a primeira versão: escondia os botões e fazia a faixa crescer sobre a lista.
- **Trocar tudo o que está no filtro, sem marcar.** Atinge lançamentos que não estão à vista.

## Consequências

- Metas, gráficos e médias dos meses passados mudam junto, porque são calculados a partir dos lançamentos.
- Planejados e metas da categoria antiga não mudam. Para excluí-la, é preciso alterá-los antes.
- Não há desfazer: para voltar, marca-se e troca-se de novo.
- Nenhuma migração.
