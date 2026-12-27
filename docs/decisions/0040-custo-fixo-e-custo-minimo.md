# ADR 0040: Custo fixo, custo mínimo e categorias essenciais

- Status: Adotada; altera os indicadores da [ADR 0030](0030-reserva-de-emergencia-e-metas-de-poupanca.md)

## Contexto

Os indicadores da Análise financeira diziam quanto se gasta, mas não quanto desse gasto dá para cortar nem quanto tempo a reserva dura gastando só o necessário. O gasto médio de 6 e o de 12 meses ocupavam dois cartões, e o "Gasto em 12 meses" repetia a média. Em Contas, o total das parcelas futuras do cartão não dizia quando elas acabam.

O usuário pediu para escolher ele mesmo quais categorias são essenciais.

## Decisão

### Categorias essenciais

- Cada usuário marca, em Categorias, as categorias de **despesa** que considera essenciais. Todas começam desmarcadas.
- A escolha fica na tabela `essential_categories` (usuário e categoria, migração **V17**), porque as categorias do sistema são compartilhadas entre os usuários.
- `PUT /api/v1/categories/{id}/essential` com `{"essential": true}` ou `false`. Repetir não muda nada. Uma categoria de receita responde `400`.
- A marca não impede excluir uma categoria sem uso: ela some junto.

### Custo mínimo mensal

É o gasto médio nas categorias essenciais nos 6 meses anteriores, o mesmo período do gasto médio usado na reserva. O cartão mostra também quantos meses a reserva cobre gastando só isso (sem contas de reserva, o patrimônio). Sem nenhuma categoria marcada, o cartão pede a escolha em vez de mostrar um número.

### Custo fixo sobre a renda

É o custo fixo médio dividido pela receita média, os dois nos 12 meses anteriores, como a taxa de poupança. Conta como fixo:

- cada **parcela**, no mês dela;
- cada despesa lançada a partir de um planejado que **se repete** (mensal ou anual).

Um planejado de uma vez só não é fixo, ao contrário do calendário ([ADR 0036](0036-calendario-de-limite-diario.md)), que o separa antes porque já está comprometido naquele mês.

### Limpeza dos cartões

- Um cartão só de **Gasto médio mensal**: o valor é o dos 6 meses, e a linha de baixo diz se está subindo, caindo ou estável (menos de 5% de diferença, como em Categorias) contra a média de até 12 meses. Com até 6 meses de uso as duas médias são iguais, e o cartão diz que ainda não há tendência.
- "Gasto em 12 meses" saiu da tela, e `last12MonthsExpenseCents`, da API.

### Fim das parcelas, em Contas

Ao lado de "Parcelas dos próximos meses", o cartão de crédito diz em que **fatura** elas terminam: o mês da fatura, e não o da parcela, porque é o nome que aparece na lista e quando se paga.

## Alternativas descartadas

- **Categorias essenciais definidas pelo Finno** (Moradia, Saúde...). O usuário quis escolher, e o que é essencial muda de pessoa para pessoa.
- **Uma coluna em `categories`.** A marca de um usuário numa categoria do sistema valeria para todos.
- **Uma marca de "conta fixa" em cada lançamento.** Seria mais um campo para preencher; planejar a conta já diz que ela se repete.
- **Um indicador de parcelas a vencer na Análise.** O valor já aparece em Contas; faltava só o fim.

## Consequências

- Uma conta fixa lançada à mão, sem passar pelo Planejamento, fica fora do custo fixo, e a porcentagem sai menor que a real.
- Excluir um planejado apaga o registro das ocorrências: os lançamentos antigos dele deixam de contar como fixos.
- O custo mínimo conta tudo o que está nas categorias marcadas, inclusive um gasto dispensável dentro delas.
- Durante a publicação, a Análise financeira pode dar erro até o site e a API ficarem na mesma versão. As outras telas aceitam a categoria sem a marca.
