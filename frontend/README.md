# Finno Frontend

Interface web do Finno, um gerenciador de finanças pessoais construído com React, TypeScript, Vite e Tailwind CSS.

## Desenvolvimento

```bash
npm ci
npm run dev
```

O Vite inicia a aplicação em `http://localhost:3000`.

O frontend chama a API por caminhos relativos (`/api/...`), então o navegador só
fala com a origem do frontend:

- **Local:** o Vite encaminha `/api` para `http://localhost:8080`. Inicie a API
  separadamente conforme as instruções do README da raiz.
- **Produção (Vercel):** o rewrite de `vercel.json` encaminha `/api` para o
  endereço público da API, no Cloud Run. Na Vercel, use `frontend` como Root
  Directory.

Assim o cookie de refresh (`HttpOnly`, `SameSite=Strict`) funciona sem domínio
próprio e sem CORS. `VITE_API_BASE_URL` só é necessária se o frontend chamar a API
direto, no mesmo site (por exemplo, `app.` e `api.` de um domínio), com essa origem
em `FRONTEND_ORIGIN` na API. Detalhes em [ambientes e deploy](../docs/deploy.md) e
na [ADR 0017](../docs/decisions/0017-ambientes-local-e-producao.md).

O login e o cadastro usam a API (`/api/v1/auth/*`). O access token JWT é mantido
somente em memória; o refresh token não fica acessível ao JavaScript.

Depois de entrar, o espaço financeiro tem oito seções: **Visão geral**,
**Transações**, **Contas**, **Calendário**, **Planejamento**, **Simulador**, **Análise financeira** e **Categorias**. Todas leem e gravam pela API autenticada; não há
dados de exemplo. Como os dados são carregados e atualizados está na
[ADR 0016](../docs/decisions/0016-frontend-ligado-a-api.md).

- **Visão geral:** abre no mês atual, e as setas trocam o mês de todos os
  blocos: indicadores (receitas, despesas, resultado e taxa de poupança, com
  variação contra o mês anterior no canto superior direito do card, em vezes quando passa de 100%
  ([ADR 0033](../docs/decisions/0033-variacoes-altas-em-vezes.md)); nos meses passados, o saldo no fim do mês),
  despesas por categoria (as 10 maiores e as demais somadas em "Outros"), variação de cada conta no mês (só o valor) e os cinco últimos lançamentos
  do mês (transferências incluídas, vindos de `/api/v1/movements`), com "Ver todas" abrindo a tela de transações no mesmo mês. O gráfico
  de saldo acumulado mostra o ano do mês escolhido, marca esse mês e, ao passar
  o mouse (ou tocar, ou usar as setas com o gráfico em foco), mostra o saldo do
  mês e a variação sobre o anterior, sem o total ganho no ano ao lado do título. Meses com patrimônio e disponível zerados ficam fora do gráfico, que some com menos de dois meses com saldo. Os números vêm de `/api/v1/summary/*`.
  Havendo reserva ou investimentos à parte, uma primeira faixa mostra o disponível, a reserva, o
  investido e o patrimônio, o gráfico ganha a linha do disponível, e o menu lateral destaca o disponível;
  Contas mostra a mesma divisão ([ADR 0037](../docs/decisions/0037-saldo-disponivel-reserva-e-investido.md)).
- **Transações:** receitas, despesas e **transferências** na mesma lista
  (`/api/v1/movements`). Abre no mês atual, com setas para os meses anteriores e a
  opção "Todo o período"; busca na descrição (e, nas transferências, no nome das
  contas) e filtros por tipo (inclusive "Transferências"), conta (uma ou mais) e categoria,
  aplicados pela API, com páginas de 20 itens. Uma faixa acima da tabela mostra
  entradas, saídas e o total de transferências do filtro inteiro, e o rodapé da
  tabela mostra quantos lançamentos ele tem. Cada linha tem uma caixa de seleção:
  com algo marcado, a faixa mostra o subtotal só dos marcados e permite excluí-los
  juntos, com confirmação; mudar um filtro limpa a seleção
  ([ADR 0032](../docs/decisions/0032-selecao-em-lote-e-filtro-de-varias-contas.md)). A mesma faixa abre um
  painel que troca a categoria dos marcados de uma vez, quando são todos do mesmo tipo ([ADR 0035](../docs/decisions/0035-troca-de-categoria-em-lote.md)). Transferências aparecem
  com a marca "⇄ Transferência", o caminho entre as contas e o valor sem sinal,
  porque não mudam o total ([ADR 0007](../docs/decisions/0007-transferencias-entre-locais.md)).
  A recarga de uma conta fora do patrimônio aparece como a despesa que é, com a categoria, e o que se lança nessa
  conta fica em cinza, porque não soma ([ADR 0043](../docs/decisions/0043-tratamento-das-contas.md)).
  "Nova transação" e "Transferir" abrem o painel lateral; a edição de uma
  transação também (data e hora, valor positivo, momento não futuro; a edição
  mantém o fuso original). Editar e excluir ficam no menu "⋮" de cada linha;
  exclusão com confirmação; transferências são
  excluídas e lançadas de novo. Despesa num cartão pode ser parcelada (até 48x),
  com o valor de cada parcela abaixo do seletor; cada parcela aparece no seu mês
  com a marca "2/3", e editar ou excluir uma parcela vale para a compra inteira
  ([ADR 0025](../docs/decisions/0025-cartao-de-credito-e-compras-parceladas.md)).
  O menu "⋮" de uma compra no cartão registra um reembolso ou a marca como
  "Aguardando reembolso"; a linha mostra o que restou de despesa e o valor da
  compra, e o filtro de tipo traz os reembolsos e as compras que aguardam
  ([ADR 0042](../docs/decisions/0042-reembolso-de-compras-no-cartao.md)).
- **Contas:** faixa com os saldos em bancos, em investimentos (quando houver) e em espécie, o que se deve nos
  cartões (quando houver), o total e a proporção entre bancos e espécie. As contas ficam à esquerda, com o tipo e a instituição embaixo do
  nome; a instituição some quando repete o nome (uma conta "Nubank" no Nubank
  aparece só como "Banco"), o que vale também na visão geral e na
  transferência. A escolhida aparece à direita com um
  seletor de ano, o menu "⋮" (data e saldo de abertura, editar e excluir), os
  números do mês (saldo no fim do mês, entradas, saídas e transferências) e um
  gráfico de barras com a variação do saldo em cada mês (para cima quando subiu,
  para baixo quando caiu), em que cada barra escolhe o
  mês; meses antes da abertura aparecem como "—". Atalhos abrem Transações
  filtrada pela conta e pelo mês. Num cartão, acima dos números ficam as
  faturas: a que falta pagar em destaque, com vencimento, situação e o botão
  "Pagar fatura" (abre a transferência já preenchida), a lista das faturas com
  as compras de cada uma, as futuras recolhidas, e o total das parcelas dos
  próximos meses, com a fatura em que elas terminam. "Nova conta" (`Banco`, `Espécie`, `Caixinha`, `Investimento` ou `Cartão`, saldo
  inicial e data de abertura; no cartão, valor devido e dias de fechamento e
  vencimento; fora do cartão, a escolha entre "Disponível", "Só patrimônio" e
  "Fora do patrimônio" ([ADR 0043](../docs/decisions/0043-tratamento-das-contas.md)) e, em "Só patrimônio", a caixa "É reserva de emergência"; o que não é
  comum no tipo aparece embaixo do nome; a caixinha não tem "Disponível", e banco e espécie podem virar caixinha em
  "Editar" ([ADR 0044](../docs/decisions/0044-caixinha.md))), "Editar" e "Transferir" abrem o painel lateral; a
  exclusão pede confirmação, e a API só a aceita com saldo zero e sem lançamentos
  ([ADR 0022](../docs/decisions/0022-tela-de-contas-e-painel-lateral.md)).
  "Emprestar" registra dinheiro emprestado a uma pessoa, com sugestão dos nomes já usados. A conta
  "A receber" mostra quem deve e quanto, com "Recebi de volta" e "Não vou receber" em cada
  empréstimo, e os quitados recolhidos ([ADR 0041](../docs/decisions/0041-emprestimos-a-outras-pessoas.md)).
- **Planejamento:** receitas e despesas planejadas (uma vez, mensal ou anual),
  que não mudam saldo até serem lançadas. No alto, a **Evolução do patrimônio**
  mostra em linha o patrimônio previsto no fim de cada mês e quanto ele cresce ou diminui a partir
  de hoje, com a linha do disponível, que supõe a meta de poupança guardada nos meses com renda e avisa quando ela
  não cabe ([ADR 0037](../docs/decisions/0037-saldo-disponivel-reserva-e-investido.md)), e o **Saldo de cada mês**, em barras acima ou abaixo do zero, o que sobra ou falta. Nos três gráficos, os meses sem renda planejada
  têm um fundo listrado, e um texto diz quando a reserva entra em uso e até que mês cobre as despesas
  ([ADR 0039](../docs/decisions/0039-meses-sem-renda.md)). O gráfico
  **Planejado por mês** traz duas barras por mês, receitas e despesas previstas, dos
  próximos doze meses; clicar num mês de qualquer gráfico (ou usar as setas) abre a lista **Planejados do mês**,
  com os totais, as ocorrências e, recolhidas, as atrasadas dos últimos doze meses
  ([ADR 0034](../docs/decisions/0034-grafico-e-lista-mensal-no-planejamento.md)) (com início no passado, o formulário mostra a caixa "Já houve pagamentos desde dd/mm?" ("recebimentos" numa receita): marcada, as datas desde o início aparecem para lançar retroativamente; desmarcada, conta a partir do cadastro); cada
  pendente tem **Lançar** (abre o formulário de transação preenchido, com valor,
  conta e data ajustáveis) e **Pular**, e uma pulada tem **Desfazer**. À direita,
  a lista dos planejados, criados e editados no painel lateral; uma despesa de
  uma vez no cartão pode ser parcelada. Na visão geral do mês corrente, o bloco
  **A lançar** mostra as pendentes do mês e as atrasadas
  ([ADR 0026](../docs/decisions/0026-receitas-e-despesas-planejadas.md)).
  Abaixo da lista do mês fica o bloco **Metas**, e a lista dos planejados fica à direita (no celular, por último). O bloco tem setas de mês e mostra cada meta num card, em duas colunas (uma no celular), com o aro de progresso, a situação e um botão ⋮ que abre um painel com a vigência, como a meta de poupança ou de reserva é calculada e as opções de editar e tirar: tetos de gasto
  e mínimos de receita, por categoria ou no total, mensais ou anuais, com a
  vigência de cada um ("desde dez/2026", "só em jan/2027"). Criar vale a partir
  do mês escolhido ou só nele; mudar o valor, só nele ou dele em diante; tirar,
  só dele, a partir dele ou de vez. Na visão geral, o bloco **Metas** mostra o progresso no mês
  escolhido (as anuais no ano dele): um aro com o lançado em cor cheia, o planejado em cor
  clara e o percentual no centro, o que falta abaixo dele e, ao lado, o nome, o valor da meta e a situação (dentro da meta, em risco,
  estourada; atingida, no caminho, abaixo). O aro é o mesmo no Planejamento, no Simulador e em Categorias;
  só o Planejamento diz de quantos meses é a reserva
  ([ADR 0027](../docs/decisions/0027-metas-de-gasto-e-receita.md)). A meta pode ser também de
  **Poupança** (percentual de todas as receitas ou de uma categoria, como Salário, ou um valor por mês)
  ou de **Reserva** (meses do gasto médio, 6 por padrão, ou um valor); o painel do ⋮ mostra a base do
  percentual, o gasto médio usado e o mês previsto para completar a reserva, e avisa quando não há
  contas de reserva ([ADR 0030](../docs/decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md)).
- **Simulador:** à esquerda, o simulador de compra (o que é, valor total, local,
  categoria, data e, no cartão, "testar até" N parcelas e o preço à vista); à
  direita (no celular, por último), as metas do mês, com um atalho para o
  Planejamento. O simulador destaca a opção que atrapalha menos metas e mostra,
  para cada número de parcelas, o valor da parcela, o menor disponível e as metas
  que deixariam de ser cumpridas. Uma compra que só cabe usando a reserva ou os
  investimentos nunca é recomendada
  ([ADR 0038](../docs/decisions/0038-metas-no-lugar-dos-criterios.md)). O julgamento vai até o último mês
  com renda planejada; a tela avisa das parcelas depois dele, do efeito na reserva e de um disponível que já
  seria negativo sem a compra ([ADR 0039](../docs/decisions/0039-meses-sem-renda.md)).
- **Análise financeira:** os **Indicadores** (gasto médio com a tendência, custo fixo sobre a renda, custo mínimo
  das categorias essenciais e quantos meses a reserva cobre assim, receita média, taxa de poupança, reserva de
  emergência em meses de gasto e gasto no ano e no anterior,
  [ADR 0030](../docs/decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md) e
  [ADR 0040](../docs/decisions/0040-custo-fixo-e-custo-minimo.md)). A evolução dos próximos meses
  fica no Planejamento ([ADR 0038](../docs/decisions/0038-metas-no-lugar-dos-criterios.md)).
- **Calendário:** o mês dia a dia, com setas de mês: receita e gasto médios por dia, limite de hoje e
  economia no ritmo atual; em cada dia, o gasto e o limite, em vermelho quando passou, e um ponto azul
  nas contas planejadas e parcelas. Clicar num dia mostra os lançamentos e o efeito dele no limite dos
  próximos; embaixo, a conta do limite linha a linha
  ([ADR 0036](../docs/decisions/0036-calendario-de-limite-diario.md)).
  O que entra ou sai da reserva e dos investimentos aparece no dia, sem mexer no limite
  ([ADR 0037](../docs/decisions/0037-saldo-disponivel-reserva-e-investido.md)).
- **Categorias:** Despesas | Receitas e Mês | Ano. Um ranking das categorias no
  período, com barra, traço na média dos 6 meses anteriores (ou no total do ano
  anterior) e a diferença, em vezes acima de 100%; ao lado, a categoria escolhida, com colunas mês a mês,
  médias de 6 e 12 meses, totais do ano, a meta do mês e os maiores lançamentos,
  com atalho para Transações filtradas. "Nova categoria" abre o cadastro no painel
  lateral; excluir (só as do usuário sem uso) fica na categoria escolhida, como a caixa
  "Essencial" das despesas ([ADR 0040](../docs/decisions/0040-custo-fixo-e-custo-minimo.md)). O
  formulário de transações tem um atalho para esta tela
  ([ADR 0031](../docs/decisions/0031-tela-de-categorias-com-analise.md),
  [entidade Category](../docs/Entities/Category.md)).

Os formulários abrem num painel lateral, que fecha com Esc, com o "×" ou
clicando fora, e devolve o foco a quem o abriu.

No celular, uma barra no topo tem o botão ☰, que abre o mesmo menu do computador
num painel pela esquerda (fecha com Esc, com o "×", clicando fora ou ao escolher a
seção; [ADR 0029](../docs/decisions/0029-menu-lateral-no-celular.md)), e
o mês da visão geral fica centralizado, numa fonte menor, com as setas ao lado e,
nos meses passados, um ícone para voltar ao mês atual na mesma linha.

O topo do espaço mostra o nome de quem entrou (`/api/v1/users/me`) e o saldo
total. Cada bloco tem o próprio estado de carregamento e de erro, com o botão
"Tentar de novo".

## Verificação

```bash
npm run typecheck
npm test -- --run
npm run build
```

## Estrutura

- `src/features/auth/`: cliente da API de autenticação e de `/users/me`, contexto JWT, formulário e página de login.
- `src/features/finance/`: tipos usados pelas telas (reexportados dos clientes HTTP), cores das categorias, cálculos de apoio e `FinanceDataContext`, que guarda contas e categorias e executa as gravações.
- `src/features/overview/`: cliente dos resumos (`api/summaryApi.ts`), visão geral e seus painéis.
- `src/features/transactions/`: cliente de `/api/v1/transactions` (só gravação), tela de transações e formulário de transações.
- `src/features/movements/`: cliente de `/api/v1/movements` e a tabela que mistura receitas, despesas e transferências, usada na tela de Transações e, sem a coluna de ações, na visão geral.
- `src/features/accounts/`: cliente de `/api/v1/accounts` (inclusive as faturas do cartão), tela de contas, faturas do cartão, gráfico de barras da variação do saldo por mês, formulário de cadastro e edição e faixa de saldos por tipo de local.
- `src/features/calendar/`: cliente de `/api/v1/daily-budget`, tela do calendário, grade do mês, dia escolhido e a conta do limite.
- `src/features/planning/`: cliente de `/api/v1/planned-items`, tela de Planejamento, gráficos por mês, formulário de planejado, lista de ocorrências, bloco "A lançar" da visão geral e as ações de lançar, pular e desfazer.
- `src/features/goals/`: cliente de `/api/v1/goals`, formulário de meta, lista de metas do Planejamento e progresso na visão geral.
- `src/features/analysis/`: cliente de `/api/v1/analysis` (a projeção também é usada no Planejamento) e `/api/v1/statistics`, indicadores, simulador e as telas de Simulador e de Análise financeira.
- `src/features/categories/`: cliente de `/api/v1/categories` e `/api/v1/statistics/categories`, cálculo das médias, tela de categorias (ranking e detalhe) e formulário de cadastro.
- `src/features/loans/`: cliente de `/api/v1/loans`, formulários de empréstimo, devolução e baixa e o painel de quem deve, usados na tela de contas.
- `src/features/refunds/`: cliente dos reembolsos e o formulário de reembolso recebido ou esperado, usados em Transações.
- `src/features/transfers/`: cliente de `/api/v1/transfers` (cadastro e exclusão) e formulário de transferência, usado nas telas de contas e de transações.
- `src/features/workspace/`: shell autenticado com navegação lateral, carregamento inicial e escolha da seção.
- `src/shared/`: formatação, datas, `useAsync`, painel lateral (`SidePanel`), filtro de várias opções (`MultiSelect`), avisos de carregamento e erro e tratamento de erros da API.
- `src/pages/`: escolha entre login e espaço autenticado.
- `src/index.css`: tema escuro do Tailwind e estilos globais.

Os testes de tela (`src/App.test.jsx`) usam uma API falsa em memória; os
clientes HTTP têm testes próprios ao lado de cada um.
