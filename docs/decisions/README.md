# Decisões de arquitetura

Decisões arquiteturais significativas devem ser registradas como ADR (*Architecture Decision Record*). Um ADR explica o contexto, a decisão escolhida e seus efeitos; ele nao e uma lista de tarefas.

## Registros

- [ADR 0001: Autenticacao stateless com JWT](0001-jwt-stateless-authentication.md)
- [ADR 0002: Valores monetários serão encapsulados em Value Object](0002-money-value-objects.md)
- [ADR 0003: Receitas e Despesas](0003-expenses-and-revenues.md)
- [ADR 0004: Rotação de refresh tokens](0004-refresh-token-rotation.md)
- [ADR 0005: Arquitetura em camadas simplificada](0005-simplified-layered-architecture.md)
- [ADR 0006: Exclusão permanente de movimentações](0006-exclusao-de-movimentacoes.md)
- [ADR 0007: Transferências entre locais de dinheiro](0007-transferencias-entre-locais.md)
- [ADR 0008: Categorias do sistema e do usuário](0008-categorias-do-sistema-e-do-usuario.md)
- [ADR 0009: Contas como locais de dinheiro](0009-contas-como-locais-de-dinheiro.md)
- [ADR 0010: Valores monetários em centavos inteiros na API](0010-valores-em-centavos-na-api.md)
- [ADR 0011: Data e hora local com fuso horário](0011-data-hora-local-com-fuso.md)
- [ADR 0012: Listagem paginada e filtrada de movimentações](0012-listagem-paginada-de-movimentacoes.md)
- [ADR 0013: Resumos do painel calculados sob demanda, sem tabela de totais](0013-resumos-calculados-sob-demanda.md)
- [ADR 0014: Saldo inicial e data de abertura das contas](0014-saldo-inicial-e-data-de-abertura.md)
- [ADR 0015: Edição e exclusão de contas](0015-edicao-e-exclusao-de-contas.md)
- [ADR 0016: Telas do frontend ligadas à API](0016-frontend-ligado-a-api.md)
- [ADR 0017: Ambientes local e de produção](0017-ambientes-local-e-producao.md)
- [ADR 0018: Migrações consolidadas antes da produção](0018-migracoes-consolidadas.md)
- [ADR 0019: API no Google Cloud Run](0019-api-no-cloud-run.md)
- [ADR 0020: Livro-razão para movimentações e transferências](0020-livro-razao.md)
- [ADR 0021: Saldo por conta ao longo do ano e lista unificada de movimentações](0021-saldo-por-conta-e-lista-unificada.md)
- [ADR 0022: Tela de Contas com conta em foco, painel lateral e transferências na lista de Transações](0022-tela-de-contas-e-painel-lateral.md)
- [ADR 0023: Remoção de `GET /api/v1/transactions`](0023-remocao-da-listagem-de-transacoes.md)
- [ADR 0024: Remoção das tabelas `legacy_transactions` e `legacy_transfers`](0024-remocao-das-tabelas-legacy.md)
- [ADR 0025: Cartão de crédito e compras parceladas](0025-cartao-de-credito-e-compras-parceladas.md)
- [ADR 0026: Receitas e despesas planejadas](0026-receitas-e-despesas-planejadas.md)
- [ADR 0027: Metas de gasto e de receita](0027-metas-de-gasto-e-receita.md)
- [ADR 0028: Critérios, projeção e simulador de compras](0028-criterios-projecao-e-simulacao.md)
- [ADR 0029: Menu lateral no celular](0029-menu-lateral-no-celular.md)
- [ADR 0030: Reserva de emergência, metas de poupança e indicadores](0030-reserva-de-emergencia-e-metas-de-poupanca.md)
- [ADR 0031: Tela de Categorias com análise por categoria](0031-tela-de-categorias-com-analise.md)
- [ADR 0032: Seleção em lote e filtro de várias contas em Transações](0032-selecao-em-lote-e-filtro-de-varias-contas.md)
- [ADR 0033: Variações acima de 100% mostradas em vezes](0033-variacoes-altas-em-vezes.md)
- [ADR 0034: Gráficos e lista mensal no Planejamento](0034-grafico-e-lista-mensal-no-planejamento.md)
- [ADR 0035: Troca de categoria em lote](0035-troca-de-categoria-em-lote.md)
- [ADR 0036: Calendário de limite diário](0036-calendario-de-limite-diario.md)
- [ADR 0037: Saldo disponível, reserva e investido](0037-saldo-disponivel-reserva-e-investido.md)
- [ADR 0038: Metas no lugar dos critérios](0038-metas-no-lugar-dos-criterios.md)
- [ADR 0039: Meses sem renda na previsão e no simulador](0039-meses-sem-renda.md)
- [ADR 0040: Custo fixo, custo mínimo e categorias essenciais](0040-custo-fixo-e-custo-minimo.md)
- [ADR 0041: Empréstimos a outras pessoas](0041-emprestimos-a-outras-pessoas.md)
- [ADR 0042: Reembolso de compras no cartão](0042-reembolso-de-compras-no-cartao.md)
- [ADR 0043: Disponível, só patrimônio ou fora do patrimônio](0043-tratamento-das-contas.md)
- [ADR 0044: Caixinha, um tipo de conta para dinheiro com destino](0044-caixinha.md)

## Modelo para novas decisões

Crie um arquivo numerado, por exemplo `0002-nome-da-decisao.md`, com:

```markdown
# ADR 0002: Titulo curto

- Status: Rejeitada | Adotada | Substituida

## Contexto
Qual problema ou necessidade motivou a decisão?

## Decisão
O que foi escolhido?

## Consequências
Quais benefícios, custos e limitações decorrem da escolha?
```
