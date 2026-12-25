# ADR 0016: Telas do frontend ligadas à API

- Status: Adotada. As telas de Contas e Transações foram refeitas na [ADR 0022](0022-tela-de-contas-e-painel-lateral.md), que mantém o padrão de dados desta ADR.

## Contexto

As telas de visão geral, transações e contas foram desenhadas sobre um contrato de dados próprio e dados de exemplo guardados em memória (`sampleData.ts`). Esse contrato listava o que faltava na API ([rotas e dados pendentes](../api/rotas-pendentes.md)). As rotas foram criadas nas ADRs 0012 a 0015, então os dados de exemplo podem sair.

Faltava decidir como as telas buscam os dados, como se mantêm atualizadas depois de uma gravação e o que fazer com o que a API não entrega, como a cor das categorias e as mensagens de erro.

## Decisão

### O contrato do frontend passa a ser o da API

`src/features/finance/model.ts` reexporta os tipos dos clientes HTTP (`Account`, `Transaction`, `Transfer` etc.). Não há mais tipos paralelos nem conversão entre eles. O que foi decidido nas ADRs anteriores chega às telas como está:

- contas `CASH`/`BANK` ([ADR 0009](0009-contas-como-locais-de-dinheiro.md));
- saldo inicial e data de abertura ([ADR 0014](0014-saldo-inicial-e-data-de-abertura.md));
- `paidAt` com hora e fuso ([ADR 0011](0011-data-hora-local-com-fuso.md));
- valores em centavos ([ADR 0010](0010-valores-em-centavos-na-api.md)).

### Dados compartilhados e dados de cada tela

- **`FinanceDataContext` guarda só o que várias telas usam:** a lista de contas e a de categorias, carregadas ao entrar. Enquanto carregam, o espaço mostra "Carregando seus dados..."; se falharem, mostra o erro com o botão "Tentar de novo".
- **Cada tela busca o próprio recorte:**
  - a visão geral pede os resumos do mês e do ano ([ADR 0013](0013-resumos-calculados-sob-demanda.md)) e as cinco últimas transações;
  - transações pede a página filtrada ([ADR 0012](0012-listagem-paginada-de-movimentacoes.md));
  - contas pede o resumo do mês e as transferências;
  - categorias usa só a lista do contexto.

  O hook `useAsync` (`src/shared/lib/useAsync.ts`) faz essas buscas e descarta respostas que chegam depois de uma busca mais nova.
- **Depois de gravar, recarrega.** Toda ação do contexto (criar, editar ou excluir transação, conta ou transferência) chama a API, recarrega as contas e incrementa um contador `version`. Criar ou excluir uma categoria recarrega a lista de categorias no lugar das contas, porque é ela que o seletor do formulário, os filtros e as cores usam. As buscas das telas dependem desse contador, então refazem a consulta. Não há atualização otimista: o que aparece é sempre o que a API devolveu.
- **Filtros e paginação ficam na API.** A busca por texto espera 300 ms sem digitação antes de consultar. A página tem 20 itens.
- **A tela de transações abre no mês atual.** O mês vira `from` (primeiro dia) e `to` (último dia), comparados com a data local de cada transação, a mesma regra do resumo mensal da visão geral; assim os totais das duas telas batem. As setas andam de mês em mês, sem passar do mês atual, porque não há transações futuras. "Todo o período" tira as datas da consulta. "Limpar filtros" não mexe no mês.
- **A visão geral também escolhe o mês.** Abre no mês atual, e as setas (componente `MonthNavigator`, compartilhado com transações) trocam o mês de todos os blocos: resumo mensal, últimas transações (com `from` e `to`) e o ano do gráfico de saldo. O card de saldo mostra o saldo de agora no mês atual e o do fim do mês nos anteriores, tirado do histórico; em janeiro, o saldo do mês anterior vem do histórico do ano anterior. O painel de contas avisa que os saldos são os de hoje, porque `GET /summary/monthly` traz o saldo atual de cada conta, e só a variação é do mês. "Ver todas" abre a tela de transações no mês escolhido.

### O que a API não entrega

- **Cor das categorias.** A API não tem cor. O frontend atribui uma cor fixa de duas paletas, uma para despesas e outra para receitas, pela ordem em que a API lista as categorias de cada tipo (`withColors` em `model.ts`).
- **Mensagens de erro.** O corpo de erro padrão do Spring não traz a mensagem de `ResponseStatusException`. Quando a resposta não tem `message`, cada ação mostra um texto próprio. Exemplo: ao excluir uma conta recusada com `409`, a tela diz que ela precisa estar com saldo zero e sem lançamentos ([ADR 0015](0015-edicao-e-exclusao-de-contas.md)). Nas categorias, o cliente HTTP (`categoriesApi.ts`) traduz o status: `409` ao criar é nome repetido; ao excluir, `409` é categoria em uso e `403` é categoria padrão.
- **"Agora" e fuso.** O formulário usa a data e a hora local do navegador e envia `Intl.DateTimeFormat().resolvedOptions().timeZone`. Na edição, a transação mantém o fuso em que foi registrada. Os testes injetam `now` e `timeZone` em `App`.

## Alternativas descartadas

- **Manter um adaptador entre o contrato antigo da interface e o da API.** As diferenças (tipo de conta, data com hora, saldo inicial) já tinham sido decididas a favor do modelo da API. Um adaptador só traduziria nomes e esconderia essas decisões.
- **Biblioteca de cache de requisições (TanStack Query, SWR).** Daria cache, deduplicação e invalidação por chave, mas é uma dependência nova para três telas. O contador `version` cobre a necessidade atual. Vale reconsiderar se as telas passarem a compartilhar muitas consultas ou precisarem de atualização em segundo plano.
- **Atualizar o estado local sem recarregar (otimista).** Os saldos, os totais do filtro e os resumos dependem de regras do backend. Repetir essas regras no frontend criaria duas fontes de verdade.
- **Carregar tudo no contexto, como os dados de exemplo.** Exigiria baixar todas as transações, o que a paginação veio evitar.

## Consequências

- Cada gravação gera algumas consultas: as contas mais as da tela aberta. Com os índices das ADRs 0012 e 0013, isso é aceitável no volume de um usuário.
- As telas mostram estados de carregamento e erro por bloco; um painel que falha não derruba os outros.
- A cor de uma categoria pode mudar se a ordem da lista da API mudar, por exemplo quando o usuário cria uma categoria. Uma cor salva na API resolveria isso, se for pedida.
- Os testes de tela (`frontend/src/App.test.jsx`) usam uma API falsa em memória, que guarda contas, transações e transferências e calcula saldos e resumos.

## Referências

- Código: `frontend/src/features/finance/FinanceDataContext.tsx`, `frontend/src/features/finance/model.ts`, `frontend/src/shared/lib/useAsync.ts` e as páginas em `frontend/src/features/*/pages/`
- Testes: `frontend/src/App.test.jsx`
- [Rotas e dados pendentes](../api/rotas-pendentes.md)
