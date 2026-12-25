# ADR 0022: Tela de Contas com conta em foco, painel lateral e transferências na lista de Transações

- Status: Adotada

## Contexto

A tela de Contas mostrava cada conta num cartão, o formulário de cadastro ao lado e, embaixo, a lista e o formulário de transferências. Ela não respondia à pergunta principal: como o saldo de cada conta evoluiu ao longo do ano. Também não ficava claro onde as transferências deviam aparecer.

O desenho escolhido, a proposta B revisada, foi discutido em várias rodadas. As rotas que ele precisa vieram na [ADR 0021](0021-saldo-por-conta-e-lista-unificada.md).

## Decisão

### Tela de Contas

- **Cabeçalho:** título, com os botões "Transferir" (a partir de duas contas) e "Nova conta". O número de contas e o saldo total ficavam ao lado do título, mas saíram porque repetiam a lista e o total da faixa de saldos. Pelo mesmo motivo, a conta em foco mostra só o nome, sem o tipo e a instituição, que já aparecem na lista. Na lista, na visão geral e na transferência, a instituição também some quando repete o nome da conta, sem diferenciar maiúsculas, acentos e espaços (`distinctInstitution`): "Nubank" no Nubank mostra só "Banco", e "Reserva" no Nubank mostra "Banco · Nubank". Assim o nome pode ser o do banco ou o do uso, sem duplicar na tela. Tornar o nome opcional em contas de banco foi descartado: mudaria a API, a migração e a regra de nomes únicos da ADR 0009 para quase o mesmo resultado.
- **Faixa de saldos:** ocupa a largura toda, com os valores em bancos e em espécie, o total e uma barra com a proporção de cada um. Ela substitui os três cartões de resumo.
- **Contas e conta em foco:** as contas ficam à esquerda, com nome, tipo, instituição e saldo. A escolhida aparece à direita com:
  - **Seletor de ano:** vai do ano de abertura da conta até o atual. A tela pede `GET /summary/account-balance-history` uma vez por ano escolhido e troca de conta sem nova chamada.
  - **Menu "⋮":** mostra a data de abertura e o saldo inicial e tem as ações "Editar conta" e "Excluir conta". A exclusão pede confirmação dentro do próprio menu.
  - **Quatro números do mês escolhido:** saldo no fim do mês, entradas, saídas e transferências (recebidas menos enviadas). Abre no mês corrente, ou em dezembro para anos passados.
  - **Gráfico de barras:** quanto o saldo variou em cada mês do ano (entradas menos saídas, mais transferências recebidas e menos enviadas; o saldo inicial não entra). As barras partem de uma linha de zero: para cima e em verde quando o saldo subiu, para baixo e em vermelho quando caiu. Cada barra é um botão que escolhe o mês dos números acima. No começo, as barras mostravam o saldo no fim de cada mês; mudaram porque o saldo acumulado cresce quase sempre e esconde quais meses foram bons ou ruins, e esse saldo já aparece no primeiro número acima do gráfico. Meses que terminam antes da abertura aparecem como "—", com uma legenda.
  - **Atalhos para a tela de Transações:** "ver em Transações", no número de transferências, abre a tela filtrada pela conta, pelo mês e pelo tipo `TRANSFERENCIA`. "Ver transações desta conta" abre a tela filtrada pela conta e pelo mês.
- **Sem lista de transações na tela de Contas:** essa lista já está na tela de Transações.

### Painel lateral para formulários

- Nova conta, editar conta, nova transferência e nova ou editar transação abrem num painel que entra pela direita, sobre a tela escurecida (`shared/components/SidePanel.tsx`).
- Para fechar, há Esc, o botão "×", o clique fora e "Cancelar".
- Ao abrir, o foco vai para o primeiro campo; ao fechar, volta a quem abriu. O Tab fica preso dentro do painel.
- O painel fecha sozinho quando a gravação dá certo, com o aviso na tela. A exceção é "Nova transação": o painel fica aberto e limpa os campos, para lançar várias em seguida.
- A transferência aberta pela tela de Contas começa com a conta em foco como origem. Pela tela de Transações, começa com a conta do filtro, se houver.

### Transferências na lista de Transações

- A tela de Transações passa a usar `GET /api/v1/movements`, que traz receitas, despesas e transferências na mesma paginação.
- **Filtro de tipo:** ganha "Transferências". Ele some quando uma categoria está escolhida, porque transferências não têm categoria.
- **Totais:** uma faixa acima da tabela mostra entradas, saídas e o total de transferências do filtro inteiro, em três colunas; no celular, uma linha por total, com o nome à esquerda e o valor à direita, porque três valores lado a lado não cabem numa tela estreita. A quantidade de lançamentos fica no rodapé da tabela, ao lado das páginas. Antes, tudo ficava numa linha de texto abaixo do título, que quebrava mal no celular. Uma linha de totais no fim da tabela foi descartada: no celular ficaria longe, e na página 1 pareceria somar só o que está na tela.
- **Linha de uma transferência:**
  - mostra o caminho ("Conta principal → Carteira"), com a observação embaixo;
  - leva a marca "⇄ Transferência" no lugar da categoria e "—" na coluna de conta;
  - mostra o valor sem sinal, porque não muda o total;
  - tem só a ação de excluir: a API não edita transferências, então para corrigir uma basta excluir e lançar de novo.
- A busca encontra transferências também pelo nome das contas.

## Alternativas descartadas

- **Formulários fixos ao lado da lista**, como antes. Ocupavam uma coluna o tempo todo e, no celular, ficavam longe da lista. O painel só aparece quando é usado.
- **Lista de transferências na tela de Contas.** Ela separava do resto o que é só mais um lançamento. Com a lista unificada, o filtro "Transferências" cobre esse uso.
- **Gráfico de linha, como o da visão geral.** As barras mostram melhor o saldo de cada mês e deixam escolher um mês com um clique ou com o teclado, sem precisar de um balão.
- **Editar transferências.** Exigiria uma rota nova na API para um caso raro. Excluir e lançar de novo resolve.

## Consequências

- `TransferList` e `fetchTransfers` saíram do frontend. `GET /api/v1/transfers` continua na API, mas a tela não o usa mais.
- A visão geral ainda usa `GET /api/v1/transactions` para as cinco últimas transações do mês. A remoção dessa rota, registrada no roadmap, depende de trocar esse bloco também. Feita na [ADR 0023](0023-remocao-da-listagem-de-transacoes.md).
- O padrão de dados da [ADR 0016](0016-frontend-ligado-a-api.md) continua: as telas usam `useAsync` e recarregam quando `version` muda depois de uma gravação.

## Referências

- Telas: `frontend/src/features/accounts/pages/AccountsPage.tsx` e `frontend/src/features/transactions/pages/TransactionsPage.tsx`
- Componentes: `AccountBalanceBars`, `BalanceSummary`, `features/movements/components/MovementsTable.tsx` e `shared/components/SidePanel.tsx`
- Testes: `frontend/src/App.test.jsx` (descrições `accounts` e `transactions`), `movementsApi.test.ts` e `transfers.test.tsx`
