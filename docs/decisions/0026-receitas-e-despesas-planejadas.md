# ADR 0026: Receitas e despesas planejadas

- Status: Adotada

## Contexto

O Finno só registrava o que já aconteceu. Para as próximas etapas (metas, projeção, simulação de compras e análise financeira; veja o [ADR 0028](0028-criterios-projecao-e-simulacao.md)) é preciso saber o que se espera receber e gastar: salário, aluguel, assinaturas, impostos anuais e compras futuras, inclusive parceladas no cartão.

Decisões tomadas com o usuário:

- um planejado só vira lançamento **com um clique**, nunca sozinho;
- as frequências são **uma vez, mensal e anual**;
- os planejados têm uma **tela própria, Planejamento**;
- transferências planejadas ficam para depois.

## Decisão

### Fora do livro-razão

Um planejado é uma expectativa e não muda saldo nenhum. Fica em tabelas próprias (V10), fora de `movements` e `ledger_entries` ([ADR 0020](0020-livro-razao.md)):

- `planned_items` guarda a regra: tipo (receita ou despesa), descrição, valor previsto, conta, categoria, frequência, data de início, data de fim opcional e parcelas;
- `planned_occurrences` guarda só o que se fez com uma ocorrência: **lançada** (com o lançamento criado) ou **pulada**. Sem registro, a ocorrência está **pendente**.

### Ocorrências calculadas

- **Uma vez:** na data de início, sem data de fim.
- **Mensal:** todo mês no dia da data de início; em meses mais curtos, no último dia.
- **Anual:** todo ano no dia e no mês da data de início; 29/02 vira 28/02 nos anos comuns.
- A data de fim, quando há, é a última data possível.
- Cada planejado diz o que fazer com as datas entre o início e o dia do cadastro (`includePast`): contar **desde a data de início** mostra essas ocorrências, para lançar retroativamente o que já aconteceu, como uma assinatura que começou semana passada ou uma conta paga com atraso; senão, o planejado conta **a partir do cadastro** e as esconde. No formulário é a caixa "Já houve pagamentos desde dd/mm?" ("recebimentos" numa receita), que aparece quando o início já passou e vem desmarcada. Uma pendente com data anterior a hoje está **atrasada**. (Revisto em 25/12/2026; veja abaixo.)

### Lançar, pular e desfazer

- **Lançar** abre o formulário de transação preenchido com o planejado. O valor, a conta, a categoria e a data podem ser ajustados (a conta de luz varia) e o lançamento é uma receita ou despesa comum, criada pela mesma regra de `POST /api/v1/transactions`. O tipo precisa ser o do planejado. Uma ocorrência atrasada abre com a data dela; uma de hoje ou futura, com agora.
- Lançar uma ocorrência futura é permitido (pagar adiantado); a data do lançamento continua não podendo ser futura.
- Excluir o lançamento apaga o registro (chave estrangeira com `ON DELETE CASCADE`) e a ocorrência volta a ficar pendente.
- **Pular** marca que a ocorrência não vai acontecer; **desfazer** devolve a pendente. Uma lançada não se desfaz por aqui: exclui-se o lançamento.

### Compra planejada parcelada

Uma despesa de uma vez num cartão pode ter parcelas, com as regras da [ADR 0025](0025-cartao-de-credito-e-compras-parceladas.md). Ao lançar, vira a compra parcelada de verdade.

### Edição e exclusão

- Editar a regra muda as ocorrências pendentes. As puladas que deixam de existir são esquecidas; as lançadas continuam aparecendo, porque o lançamento aconteceu.
- Excluir o planejado apaga as suas ocorrências registradas; os lançamentos criados continuam.
- Uma conta ou categoria usada por um planejado não pode ser excluída (`409`): é preciso mudar ou excluir o planejado antes, para que ele não suma sem aviso.

### Telas

- **Planejamento** (arranjo substituído pela [ADR 0034](0034-grafico-e-lista-mensal-no-planejamento.md))**:** as ocorrências dos próximos doze meses, numa janela da altura de três meses que rola para os demais, com cada mês recolhido no resumo de entradas, saídas e saldo até ser aberto, com o total previsto de cada mês, e as atrasadas dos doze meses anteriores; ao lado, a lista dos planejados, criados e editados no painel lateral ([ADR 0022](0022-tela-de-contas-e-painel-lateral.md)).
- **Visão geral:** no mês corrente, o bloco **A lançar**, com as pendentes do mês e as atrasadas dos doze meses anteriores, que some quando não há nada pendente.

## Alternativas descartadas

- **Lançar sozinho na data.** Criaria lançamentos com valores que podem estar errados ou de coisas que não aconteceram, e o livro-razão deixaria de registrar só fatos.
- **Gravar cada ocorrência futura.** Uma regra mensal sem fim exigiria gerar linhas indefinidamente e reescrevê-las a cada edição. Calcular a partir da regra segue o caminho das faturas e dos resumos ([ADR 0013](0013-resumos-calculados-sob-demanda.md)).
- **Planejados como lançamentos futuros no livro-razão.** Misturaria expectativa com fato: saldos, totais e a lista de Transações teriam de filtrar o que ainda não aconteceu.
- **Uma regra fixa para as datas antes do cadastro.** Escondê-las sempre (a primeira versão) impedia o lançamento retroativo: uma mensalidade cadastrada em 25/12 com início em 20/12 só aparecia a partir de 20/01. Mostrá-las sempre obrigaria quem cadastra o salário hoje com início em janeiro a pular onze meses. Por isso virou uma escolha de cada planejado.

## Revisão de 25/12/2026

No uso, o usuário cadastrou uma assinatura mensal com início em 20/12/2026 depois desse dia, e a ocorrência de 20/12 não apareceu. Como há despesas que não se pagam no dia, o usuário pediu para escolher, em cada planejado, se ele conta desde a data de início ou a partir do cadastro. A migração V11 acrescenta `include_past`, verdadeiro para os já cadastrados (e na API, quando o campo não é enviado). O formulário mostra a caixa "Já houve pagamentos desde dd/mm?" ("recebimentos" numa receita) quando a data de início já passou; desmarcada, o planejado conta a partir do cadastro. As telas mostram as atrasadas dos últimos doze meses (antes, três).

## Consequências

- O que se espera receber e gastar fica disponível mês a mês, base da projeção, das metas e dos critérios das próximas fases.
- O livro-razão continua só com fatos; o vínculo entre a ocorrência e o lançamento permite comparar previsto com realizado.
- Uma consulta a mais na visão geral do mês corrente.
- Transferências planejadas (como guardar dinheiro todo mês) ficam para uma decisão futura.
