# Roadmap

Este roadmap e uma proposta inicial, não um compromisso de prazo. Prioridades e escopo devem ser revistos conforme o projeto evoluir.

## Concluído

- [x] Estrutura inicial da API e persistência PostgreSQL com migrações Flyway.
- [x] Implementar autenticação baseada em Tokens JWT
- [x] Definir como valores monetários e moeda serão representados.
- [x] Criar entidade Account
- [x] Definir os conceitos e regras de negócio de receita e despesa.
- [x] Criar fluxo de criação de conta
- [x] Diferenciar dinheiro físico e contas bancárias, preservando contas existentes.
- [x] Conectar o frontend ao JWT existente para consultar e cadastrar locais de dinheiro.
- [x] Consultar transações por período e apresentar um dashboard financeiro inicial.
- [x] Adicionar seed local fictício, explícito e idempotente para demonstração.
- [x] Definir o formato e a politica de expiracao/renovacao dos tokens.
- [x] Implementar CRUD de movimentações financeiras e atualizar saldos das carteiras.
- [x] Definir os conceitos e regras de negócio de uma transferência e permitir mover dinheiro entre espécie e bancos sem alterar o total ([ADR 0007](decisions/0007-transferencias-entre-locais.md)).
- [x] Cobrir as rotas e os dados que o frontend precisa ([rotas e dados pendentes](api/rotas-pendentes.md)).
- [x] Ligar as telas de visão geral, transações e contas à API, sem dados de exemplo, e mostrar as transferências e o resumo por tipo de local na tela de contas ([ADR 0016](decisions/0016-frontend-ligado-a-api.md)).
- [x] Separar a configuração local da de produção (perfis `local` e `prod`, sem segredos padrão fora do local) e preparar o rewrite da Vercel ([ADR 0017](decisions/0017-ambientes-local-e-producao.md)).
- [x] Consolidar as migrações em uma por tabela antes do primeiro deploy ([ADR 0018](decisions/0018-migracoes-consolidadas.md)).
- [x] Escolher o serviço da API: Google Cloud Run em São Paulo, com o `backend/Dockerfile` ([ADR 0019](decisions/0019-api-no-cloud-run.md)).
- [x] Publicar a API no Cloud Run (`finno-java-api`, São Paulo), ligada ao banco da Neon, com deploy automático pelo gatilho do Cloud Build.
- [x] Publicar o frontend na Vercel, com o rewrite apontando para a API ([ambientes e deploy](deploy.md)).
- [x] Tela de categorias no frontend: lista as padrão e as do usuário, cria e exclui as do usuário ([ADR 0008](decisions/0008-categorias-do-sistema-e-do-usuario.md)).
- [x] Filtro por mês na tela de transações, que abre no mês atual ([ADR 0016](decisions/0016-frontend-ligado-a-api.md)).
- [x] Escolha do mês na visão geral e saldo de cada mês ao passar o mouse no gráfico ([ADR 0016](decisions/0016-frontend-ligado-a-api.md)).
- [x] Gravar receitas, despesas e transferências num livro-razão (cabeçalhos e linhas por conta), sem mudar a API ([ADR 0020](decisions/0020-livro-razao.md)).

## Em andamento

- [ ] Nova tela de Contas, sobre o livro-razão ([ADR 0020](decisions/0020-livro-razao.md)):
  - [x] Rota com o saldo de cada conta no fim de cada mês do ano ([ADR 0021](decisions/0021-saldo-por-conta-e-lista-unificada.md)).
  - [x] Lista com receitas, despesas e transferências na mesma paginação, em `GET /api/v1/movements` ([ADR 0021](decisions/0021-saldo-por-conta-e-lista-unificada.md)).
  - [x] Tela de Contas com lista e conta em foco, gráfico do saldo por mês, seletor de ano e menu de ações; formulários num painel lateral; transferências na tela de Transações ([ADR 0022](decisions/0022-tela-de-contas-e-painel-lateral.md)).
- [x] Apagar `legacy_transactions` e `legacy_transfers` na V8, depois de conferir os números em produção ([ADR 0024](decisions/0024-remocao-das-tabelas-legacy.md)).
- [x] Remover `GET /api/v1/transactions`; a visão geral também usa `GET /api/v1/movements` ([ADR 0023](decisions/0023-remocao-da-listagem-de-transacoes.md)).


## Proposto

- [ ] Definir a política de exclusão de dados
- [ ] Criar estratégias de Reembolso.
- [ ] Definir as primeiras permissões do sistema e criar a tabela permissions no banco de dados
- [ ] Criar Agendamento de Transações.
- [ ] Transferências planejadas.
- [ ] Quanto falta recarregar numa conta fora do patrimônio, como o cartão de transporte.

### 3. Organizar e consultar dados financeiros

- [x] Custo fixo sobre a renda e custo mínimo mensal na Análise financeira, com as categorias essenciais escolhidas em Categorias, e a fatura em que as parcelas terminam em Contas ([ADR 0040](decisions/0040-custo-fixo-e-custo-minimo.md)).
- [x] Empréstimos a outras pessoas, com quem deve e quanto, sem contar a devolução como receita ([ADR 0041](decisions/0041-emprestimos-a-outras-pessoas.md)).
- [x] Contas disponíveis, só no patrimônio ou fora dele, como um cartão de transporte: a recarga é despesa, e as passagens só baixam o saldo dele ([ADR 0043](decisions/0043-tratamento-das-contas.md)).
- [x] Caixinha, um tipo de conta para dinheiro separado para um fim; banco e espécie podem virar caixinha ([ADR 0044](decisions/0044-caixinha.md)).
- [x] Reembolso total ou parcial de compras no cartão, descontado da despesa, com a etiqueta "Aguardando reembolso" ([ADR 0042](decisions/0042-reembolso-de-compras-no-cartao.md)).
- [x] Meses sem renda planejada: o simulador julga só até o último mês com renda, e o Planejamento mostra até quando a reserva cobre as despesas ([ADR 0039](decisions/0039-meses-sem-renda.md)).
- [x] Calendário com a receita e o gasto médios por dia e o limite de gasto de cada dia, que se ajusta ao longo do mês ([ADR 0036](decisions/0036-calendario-de-limite-diario.md)).
- [x] Saldo disponível separado da reserva de emergência e dos investimentos sem liquidez, na Visão geral, em Contas, no Planejamento, no Simulador e no Calendário ([ADR 0037](decisions/0037-saldo-disponivel-reserva-e-investido.md)).
- [x] Troca de categoria de vários lançamentos de uma vez, em Transações ([ADR 0035](decisions/0035-troca-de-categoria-em-lote.md)).
- [x] Planejamento com a evolução do patrimônio, o saldo e as receitas e despesas de cada mês em gráficos, lista do mês escolhido e metas em duas colunas ([ADR 0034](decisions/0034-grafico-e-lista-mensal-no-planejamento.md)).
- [x] Variações acima de 100% em vezes ("+2x" a "4x", "−2x" a "−4x") na Visão geral e em Categorias ([ADR 0033](decisions/0033-variacoes-altas-em-vezes.md)).
- [x] Seleção de lançamentos em Transações, com subtotal e exclusão em lote, e filtro por várias contas ([ADR 0032](decisions/0032-selecao-em-lote-e-filtro-de-varias-contas.md)).
- [x] Tela de Categorias com o ranking do mês ou do ano contra a média, o detalhe mês a mês de cada categoria e `GET /api/v1/statistics/categories`; a Visão geral mostra as 10 maiores categorias e "Outros" ([ADR 0031](decisions/0031-tela-de-categorias-com-analise.md)).
- [x] Contas de investimento e reserva de emergência, metas de poupança (percentual ou valor, por transferência para a reserva) e de reserva (meses do gasto médio, com previsão), e indicadores em `GET /api/v1/statistics` na Análise financeira ([ADR 0030](decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md)).
- [x] Projeção dos próximos 12 meses e simulador de compras parceladas ([ADR 0028](decisions/0028-criterios-projecao-e-simulacao.md)), avaliados pelas metas, no lugar dos critérios ([ADR 0038](decisions/0038-metas-no-lugar-dos-criterios.md)).
- [x] Metas de gasto e de receita, por categoria ou total, mensais ou anuais, com progresso na visão geral ([ADR 0027](decisions/0027-metas-de-gasto-e-receita.md)).
- [x] Receitas e despesas planejadas (uma vez, mensal e anual), lançadas com um clique, e a tela Planejamento ([ADR 0026](decisions/0026-receitas-e-despesas-planejadas.md)).
- [x] Cartão de crédito como tipo de conta, com faturas calculadas e pagamento da fatura como transferência ([ADR 0025](decisions/0025-cartao-de-credito-e-compras-parceladas.md)).
- [x] Compras parceladas no cartão, com uma linha por parcela no livro-razão e cada parcela no seu mês ([ADR 0025](decisions/0025-cartao-de-credito-e-compras-parceladas.md)).
- [x] Editar contas (nome, instituição, saldo inicial e data de abertura) e excluir contas com saldo zero e sem lançamentos ([ADR 0015](decisions/0015-edicao-e-exclusao-de-contas.md)).
- [x] Expor os dados do usuário autenticado em `GET /api/v1/users/me`.
- [x] Guardar o saldo inicial e a data de abertura das contas, para o histórico de saldo não contar o saldo inicial antes da abertura ([ADR 0014](decisions/0014-saldo-inicial-e-data-de-abertura.md)).
- [x] Resumos do painel (mês e saldo ao longo do ano) calculados sob demanda, sem tabela de totais ([ADR 0013](decisions/0013-resumos-calculados-sob-demanda.md)).
- [x] Filtrar e paginar a listagem de movimentações, com os totais do filtro ([ADR 0012](decisions/0012-listagem-paginada-de-movimentacoes.md)).
- [x] Guardar data e hora local com o fuso IANA em movimentações e transferências ([ADR 0011](decisions/0011-data-hora-local-com-fuso.md)).
- [x] Trafegar valores monetários como centavos inteiros na API ([ADR 0010](decisions/0010-valores-em-centavos-na-api.md)).
- [x] Definir contas como locais de dinheiro (`CASH`/`BANK`), com nome único por usuário junto com a instituição ([ADR 0009](decisions/0009-contas-como-locais-de-dinheiro.md)).
- [x] Avaliar categorias para movimentações: categorias do sistema e do usuário, escolhidas por id ([ADR 0008](decisions/0008-categorias-do-sistema-e-do-usuario.md)).
- [ ] Definir consultas de saldo e períodos, incluindo suas regras de cálculo.
- [ ] Adicionar testes para regras de negócio e isolamento dos dados por usuário.

### 4. Preparar a API para uso

- [ ] Publicar uma especificação de API (por exemplo, OpenAPI).
- [ ] Documentar configuração e execução dos ambientes.
- [ ] Definir estrategia de deploy, observabilidade e gestão de segredos.
