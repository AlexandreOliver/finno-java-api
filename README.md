# Finno

API REST para Sistema de Gestão Financeira Pessoal. Projeto de portfólio construído com Java 21 e Spring Boot.

> Esse Projeto é uma implementação em java do [finno](https://github.com/AlexandreOliver/finno)

> API com autenticação stateless por JWT, pensada como base para uma evolução multi-plataforma, incluindo aplicativo mobile.

---

## Stack

- **Linguagem:** Java 21
- **Framework:** Spring Boot 4.1.0
- **Persistência:** Spring Data JPA + PostgreSQL
- **Build:** Maven
- **Ambiente local:** Docker Compose (PostgreSQL)
- **Autenticação:** Spring Security + JWT (HS256)

---

## Documentação

 - [Docs](docs/README.md)

---

## Arquitetura

O fluxo principal segue uma arquitetura em camadas simples:

```text
HTTP → Controller → Service → Repository → Entity (JPA) → PostgreSQL
          ↕
         DTOs
```

- **Controllers** recebem requisições HTTP, validam DTOs e formam as respostas.
- **Services** coordenam os casos de uso e as regras de negócio.
- **Repositories** consultam e persistem dados.
- **Entities** representam o modelo de persistência JPA.
- **DTOs** definem os contratos da API; entities não devem ser retornadas diretamente.

Value objects e modelos de domínio separados são usados quando tornam uma regra mais clara ou segura, sem serem exigidos para toda funcionalidade. A estrutura do backend está em `backend/src/main/java/api/financas/`: `controllers`, `services`, `persistence`, `entity`, `dtos`, além de `domain` e `enums`.

Essa abordagem substitui a separação mais estrita anterior. A decisão e seus trade-offs estão registrados na [ADR 0005](docs/decisions/0005-simplified-layered-architecture.md). Outras decisões relevantes incluem:

- **Migrações**: banco de dados versionado com Flyway.
- **Autenticação**: access tokens JWT e refresh tokens rotacionados, conforme as [ADRs de autenticação](docs/decisions/README.md).

## Estrutura do repositório

```text
.
├── backend/       # API Java/Spring Boot e Maven
├── frontend/      # Aplicação React/TypeScript e package.json
├── docs/          # Documentação compartilhada do projeto
└── docker-compose.yaml
```

Abra a **raiz do repositório** como projeto no IntelliJ. O Maven do backend fica em `backend/pom.xml`; o IntelliJ pode importar esse arquivo como projeto Maven sem mover a raiz do projeto. Para o frontend, use o suporte JavaScript/TypeScript do IntelliJ IDEA Ultimate e configure o Node.js do ambiente. O `frontend/package.json` disponibiliza os scripts `dev`, `typecheck`, `test` e `build`, que podem ser executados pelo painel npm ou pelo terminal integrado, com `frontend/` como diretório de trabalho.

O backend e o frontend continuam sendo aplicações separadas, com dependências e comandos próprios. Não adicione `frontend/` como fonte Java nem exclua sua pasta da indexação se pretende editar o frontend no IntelliJ.

### Configuração inicial no IntelliJ

1. Abra a raiz do repositório (`finno-java-api`), não apenas `backend/`.
2. Se o Maven não for importado automaticamente, adicione `backend/pom.xml` como projeto Maven.
3. Configure um Node.js instalado no ambiente em **Settings → Languages & Frameworks → JavaScript Runtime** e habilite o gerenciador npm para `frontend/package.json`.
4. Execute os scripts do frontend pelo painel npm; para subir a API, use a configuração Spring Boot ou o terminal com diretório de trabalho `backend/`.

O suporte completo a JavaScript/TypeScript e ao painel npm requer IntelliJ IDEA Ultimate com o plugin JavaScript and TypeScript habilitado. O Community permite manter o repositório aberto e usar o terminal integrado, mas não oferece os mesmos recursos de edição e execução para o frontend.

---

## Como rodar localmente

```bash
# 1. Configure as credenciais locais, se ainda não existir .env
test -f .env || cp .env.example .env
#    O perfil local (padrão) já tem valores de desenvolvimento para o banco,
#    a chave JWT e o CORS; o .env só precisa sobrescrever o que for diferente.

# 2. Subir o banco de dados
docker compose up -d

# 3. Rodar a API (a partir de backend/; o Compose lê .env, a API precisa exportar)
cd backend
set -a
. ../.env
set +a
./mvnw spring-boot:run
```

Sem perfil ativo, a API usa o perfil `local`: banco do `docker-compose.yaml`, uma chave JWT de desenvolvimento e o CORS liberado para `http://localhost:3000`. A aplicação sobe em `http://localhost:8080` (ou na porta da variável `PORT`).

Produção usa o perfil `prod`, o banco na Neon, a API no Google Cloud Run (imagem do `backend/Dockerfile`) e o frontend na Vercel, e exige `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` e `JWT_SECRET` (gere com `openssl rand -base64 32`); sem elas a API não sobe. Variáveis, perfis e passo a passo estão em [ambientes e deploy](docs/deploy.md) e na [ADR 0017](docs/decisions/0017-ambientes-local-e-producao.md).

### Autenticação

- `POST /api/v1/auth/register` - Para criar um usuário envie `name`, `email` e `password`; a resposta contém o identificador e uma conta financeira inicial é criada.
- `POST /api/v1/auth/login` - Login com `email` e `password`; retorna o access token e define o cookie `HttpOnly` de refresh token.
- `POST /api/v1/auth/refresh` - Rotaciona o refresh token enviado por cookie e retorna um novo access token.
- `POST /api/v1/auth/logout` - Revoga a família de refresh tokens da sessão e limpa o cookie.
- `GET /api/v1/users/me` - Devolve `id`, `name` e `email` do usuário autenticado. Veja a [entidade User](docs/Entities/User.md).
- `GET /api/v1/accounts` e `POST /api/v1/accounts` - Listam e cadastram locais de dinheiro (`CASH` para espécie, `BANK` para banco, `INVESTMENT` para investimento, `CREDIT_CARD` para cartão de crédito ou `POT` para caixinha) do usuário autenticado. O cadastro recebe nome, instituição opcional (não vale para `CASH`), saldo inicial em centavos (`openingBalanceCents`), data de abertura (`openedOn`, `YYYY-MM-DD`, não futura), `emergencyReserve` (se a conta é reserva de emergência; não vale no cartão) e, no cartão, `closingDay` e `dueDay`; a resposta traz `upcomingCents`, as parcelas de meses futuros que ainda não entram em `balanceCents`; nome repetido na mesma instituição responde `409`. `PUT /api/v1/accounts/{id}` edita nome, instituição, saldo inicial e data de abertura (o tipo, em `type`, só muda de `CASH` ou `BANK` para `POT`; [ADR 0044](docs/decisions/0044-caixinha.md)), e `DELETE /api/v1/accounts/{id}` exclui um local com saldo zero e sem lançamentos (senão, `409`). Veja a [entidade Account](docs/Entities/Account.md). `wealthTreatment` diz se a conta é disponível (`AVAILABLE`), só patrimônio (`NET_WORTH_ONLY`) ou fora dele (`OUTSIDE`), como um cartão de transporte ([ADR 0043](docs/decisions/0043-tratamento-das-contas.md)).
- `GET /api/v1/accounts/{id}/invoices?timeZone=` - Calcula as faturas de um cartão, com fechamento, vencimento, situação, total, valor pago e itens ([ADR 0025](docs/decisions/0025-cartao-de-credito-e-compras-parceladas.md)).
- `GET /api/v1/categories`, `POST /api/v1/categories` e `DELETE /api/v1/categories/{id}` - Listam as categorias do sistema e as do usuário, criam uma categoria do usuário (`label`, `description` e `appliesTo`) e excluem uma categoria do usuário sem uso. Nomes repetidos respondem `409`. Veja a [entidade Category](docs/Entities/Category.md). Categoria usada por um planejado ou por uma meta também não pode ser excluída. `PUT /api/v1/categories/{id}/essential` marca ou desmarca uma categoria de despesa como essencial ([ADR 0040](docs/decisions/0040-custo-fixo-e-custo-minimo.md)).
- `GET`, `POST /api/v1/planned-items`, `PUT` e `DELETE /api/v1/planned-items/{id}` - Receitas e despesas planejadas (uma vez, mensal ou anual), que não mudam saldo. `GET /api/v1/planned-items/occurrences?from=YYYY-MM&to=YYYY-MM&timeZone=` calcula as ocorrências com a situação de cada uma; `POST .../{id}/occurrences/{dueOn}/realize` lança (corpo de `POST /api/v1/transactions`), `POST .../skip` pula e `DELETE .../{id}/occurrences/{dueOn}` desfaz o pulo. Veja os [planejados](docs/Entities/PlannedItem.md) e a [ADR 0026](docs/decisions/0026-receitas-e-despesas-planejadas.md).
- `GET /api/v1/goals?month=`, `POST /api/v1/goals`, `PUT` e `DELETE /api/v1/goals/{id}` - Metas de gasto (teto) e de receita (mínimo), de uma categoria ou do total (`categoryId` nulo), mensais ou anuais, e de poupança (`SAVINGS`, `percent` das receitas ou valor, medida pelas transferências para as contas da reserva) e de reserva de emergência (`EMERGENCY_RESERVE`, `months` do gasto médio ou valor), com vigência: criar vale a partir do mês ou só nele; mudar o valor (`scope` `ONLY_THIS` ou `FROM_THIS`) e tirar (`?month=&scope=`, ou de vez) também. `GET /api/v1/goals/progress?month=YYYY-MM&timeZone=` calcula, para cada meta, o alvo, o lançado e os planejados pendentes no período, a situação e, na reserva, o mês previsto para completar. Veja as [metas](docs/Entities/Goal.md), a [ADR 0027](docs/decisions/0027-metas-de-gasto-e-receita.md) e a [ADR 0030](docs/decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md).
- `GET /api/v1/daily-budget?month=YYYY-MM&timeZone=` - O calendário do mês: receitas, economia da meta de Poupança, contas planejadas e parcelas, o que fica livre, as médias por dia e, em cada dia, o limite, o gasto e os lançamentos ([ADR 0036](docs/decisions/0036-calendario-de-limite-diario.md)).
- `GET /api/v1/analysis/projection?from=YYYY-MM&months=&timeZone=` projeta os próximos meses (receitas, despesas, parcelas, patrimônio e as metas de cada um); `POST /api/v1/analysis/simulation?timeZone=` testa uma compra em 1x a Nx, sem gravar nada, e recomenda o número de parcelas que atrapalha menos metas sem usar a reserva. Veja a [análise financeira](docs/flows/financial-analysis.md) e a [ADR 0038](docs/decisions/0038-metas-no-lugar-dos-criterios.md). As duas separam o disponível da reserva e dos investimentos e supõem a meta de poupança guardada nos meses com renda ([ADR 0037](docs/decisions/0037-saldo-disponivel-reserva-e-investido.md)). Nos meses sem renda prevista, a previsão usa a reserva, e a simulação só julga até o último mês com renda ([ADR 0039](docs/decisions/0039-meses-sem-renda.md)).
- `GET /api/v1/statistics?month=YYYY-MM&timeZone=` - Indicadores em relação ao mês: gasto médio mensal de 6 e de 12 meses, receita média, taxa de poupança, gasto no ano e no ano anterior, a reserva de emergência em reais e em meses de gasto ([ADR 0030](docs/decisions/0030-reserva-de-emergencia-e-metas-de-poupanca.md)), o custo fixo sobre a renda e o custo mínimo das categorias essenciais ([ADR 0040](docs/decisions/0040-custo-fixo-e-custo-minimo.md)).
- `GET /api/v1/statistics/categories?year=&type=SAIDA|ENTRADA&timeZone=` - Para cada categoria com lançamentos, os 24 valores mensais (em centavos positivos) de janeiro do ano anterior a dezembro do ano pedido, com o mês atual e o da primeira conta; base da tela de Categorias ([ADR 0031](docs/decisions/0031-tela-de-categorias-com-analise.md)).
- `POST /api/v1/transactions`, `PUT /api/v1/transactions/{id}` e `DELETE /api/v1/transactions/{id}` - Cadastram, editam e excluem movimentações; a categoria é informada por `categoryId`. Despesas no cartão aceitam `installments` (1 a 48) e viram uma parcela por mês; editar ou excluir vale para a compra inteira. A exclusão é permanente e recalcula o saldo afetado.
- `GET /api/v1/transfers`, `POST /api/v1/transfers` e `DELETE /api/v1/transfers/{id}` - Listam, registram e excluem transferências entre locais do usuário (por exemplo, um saque ou um depósito em espécie). Debitam a origem e creditam o destino sem alterar o total nem gerar receita ou despesa, exceto a recarga de uma conta `OUTSIDE`, que exige `categoryId` e conta como despesa ([ADR 0043](docs/decisions/0043-tratamento-das-contas.md)). Veja a [entidade Transfer](docs/Entities/Transfer.md).
- `GET /api/v1/loans`, `POST /api/v1/loans`, `POST /api/v1/loans/{id}/repayments` e `POST /api/v1/loans/{id}/write-offs` - Empréstimos a outras pessoas (`person`): listam cada um com o que falta (`outstandingCents`), registram um novo, a devolução e a parte que não vai voltar, que vira despesa. Emprestar e receber de volta são transferências com a conta "A receber" (`RECEIVABLE`), criada no primeiro empréstimo. Excluem-se pelas rotas de transferências e de transações ([ADR 0041](docs/decisions/0041-emprestimos-a-outras-pessoas.md)).
- `POST /api/v1/transactions/{id}/refunds` e `DELETE /api/v1/refunds/{id}` - Registram e excluem um reembolso, total ou parcial, de uma compra no cartão (`accountId`, `amountCents`, `receivedAt`, `timeZone`): o valor sai da despesa, no mês da compra, e não vira receita. `PUT` (`amountCents`) e `DELETE /api/v1/transactions/{id}/expected-refund` marcam e desmarcam a compra como aguardando reembolso ([ADR 0042](docs/decisions/0042-reembolso-de-compras-no-cartao.md)).
- `PUT /api/v1/transactions/category` - Troca a categoria de várias receitas ou despesas do mesmo tipo (`transactionIds` e `categoryId`), todas ou nenhuma, sem mudar saldos ([ADR 0035](docs/decisions/0035-troca-de-categoria-em-lote.md)).
- `GET /api/v1/movements` - Lista receitas, despesas e transferências do usuário autenticado numa só paginação, com filtros opcionais `from` e `to` (`YYYY-MM-DD`, inclusivos), `type` (`ENTRADA`, `SAIDA`, `TRANSFERENCIA` ou `REEMBOLSO`), `awaitingRefund` (só compras que aguardam reembolso), `accountId` (pode ser repetido, para várias contas), `categoryId`, `q` (busca na descrição), `timeZone` (para saber qual é o mês corrente), `page` e `size`; os totais trazem receitas, despesas e transferências do filtro inteiro. Veja a [lista unificada](docs/Entities/Ledger.md#lista-unificada). Cada parcela de compra no cartão é um item, com o campo `installment`, e parcelas de meses futuros só aparecem no mês delas. É a única listagem: `GET /api/v1/transactions` foi removida ([ADR 0023](docs/decisions/0023-remocao-da-listagem-de-transacoes.md)).
- `GET /api/v1/summary/monthly?month=YYYY-MM` e `GET /api/v1/summary/balance-history?year=YYYY&timeZone=America/Sao_Paulo` - Resumos do painel: totais do mês e do anterior, despesas por categoria e variação de cada conta; e o patrimônio no fim de cada mês do ano, dividido em disponível, reserva, investido e a receber ([ADR 0037](docs/decisions/0037-saldo-disponivel-reserva-e-investido.md)). Veja os [resumos do painel](docs/flows/dashboard-summary.md).
- `GET /api/v1/summary/account-balance-history?year=YYYY&timeZone=America/Sao_Paulo` - Saldo de cada conta no fim de cada mês do ano, com as receitas, despesas e transferências do mês ([ADR 0021](docs/decisions/0021-saldo-por-conta-e-lista-unificada.md)).
- Receitas, despesas e transferências são gravadas num livro-razão, com um cabeçalho por movimentação e uma linha por conta afetada; as rotas acima não mudaram com isso ([ADR 0020](docs/decisions/0020-livro-razao.md) e [livro-razão](docs/Entities/Ledger.md)).
- Datas de movimentações e transferências são data e hora local (`"2026-12-20T14:35"`) com o fuso IANA de quem registrou (`timeZone`); não podem ser futuras ([ADR 0011](docs/decisions/0011-data-hora-local-com-fuso.md)).
- Todos os valores monetários, nas requisições e nas respostas, são centavos inteiros (`amountCents`, `balanceCents`, `openingBalanceCents`); decimais respondem `400` ([ADR 0010](docs/decisions/0010-valores-em-centavos-na-api.md)).
- Veja o [fluxo de autenticação](docs/flows/authentication.md) para detalhes.
- Envie `Authorization: Bearer <accessToken>` nas demais rotas; sem token válido elas respondem `401`.

### Dashboard e dados de demonstração

Para abrir o dashboard, inicie o frontend a partir de `frontend/` com `npm ci` e
`npm run dev`, além da API e do PostgreSQL. O dashboard começa mostrando o mês
atual e consulta carteiras e transações pela API autenticada.

Para popular um banco local novo com dados fictícios, ative explicitamente o
perfil Spring `demo` ao iniciar a API:

```bash
cd backend
set -a
. ../.env
set +a
SPRING_PROFILES_ACTIVE=demo ./mvnw spring-boot:run
```

O perfil `demo` ativa junto o perfil `local` e cria o usuário `demo@finno.local` com senha `FinnoDemo123!`, duas
carteiras/contas, categorias e movimentações de exemplo. O seed é aditivo e
idempotente: se o usuário demo já existir, não modifica os dados existentes.
Essas credenciais são públicas e servem somente para desenvolvimento local;
não ative o perfil `demo` em produção.

---

## Estrutura de branches e commits

- Uma branch por módulo funcional (`feature/01-arquitetura-inicial`, `feature/02-design-banco`, ...)
- Commits seguindo [Conventional Commits](https://www.conventionalcommits.org/), escopo = módulo:
  ```
  feat(banco): cria entidade Transacao com enum TipoTransacao
  fix(servico): corrige cálculo de saldo ao excluir transação
  ```

---

## Licença

Projeto de portfólio pessoal — uso livre para fins de estudo e referência.
