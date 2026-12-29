# Resumos do painel

Rotas que alimentam a visão geral: os totais do mês, as despesas por categoria, a variação de cada conta e o saldo total ao longo do ano. São calculadas sob demanda a partir do [livro-razão](../Entities/Ledger.md), sem tabela de totais: tudo sai das linhas, pela data de cada linha, para que cada parcela de uma compra no cartão conte no seu mês ([ADRs 0020](../decisions/0020-livro-razao.md) e [0025](../decisions/0025-cartao-de-credito-e-compras-parceladas.md)). O saldo de cada conta no resumo mensal desconta as parcelas de meses futuros. O motivo e as alternativas estão na [ADR 0013](../decisions/0013-resumos-calculados-sob-demanda.md).

As duas rotas exigem `Authorization: Bearer <accessToken>` e consideram só as contas do usuário autenticado. Valores são centavos inteiros ([ADR 0010](../decisions/0010-valores-em-centavos-na-api.md)). Meses seguem a data local de cada lançamento ([ADR 0011](../decisions/0011-data-hora-local-com-fuso.md)).

## `GET /api/v1/summary/monthly?month=YYYY-MM`

`month` é obrigatório, de `1970-01` a `9998-12`. Sem ele, com formato inválido ou fora da faixa, a rota responde `400`.

```json
{
  "month":         { "month": "2026-12", "revenueCents": 545000, "expenseCents": 226600, "resultCents": 318400 },
  "previousMonth": { "month": "2026-11", "revenueCents": 508000, "expenseCents": 232360, "resultCents": 275640 },
  "expensesByCategory": [
    { "categoryId": "…", "categoryLabel": "Moradia", "amountCents": 165000 }
  ],
  "accounts": [
    { "accountId": "…", "label": "Carteira", "type": "CASH", "institutionName": null,
      "balanceCents": 95880, "changeCents": 74530, "transfersInCents": 15000, "transfersOutCents": 0 }
  ]
}
```

- `resultCents` é receitas menos despesas. A taxa de poupança (`resultCents / revenueCents`) fica a cargo de quem exibe.
- `expensesByCategory` traz só categorias com despesa no mês, da maior para a menor.
- `accounts` traz todas as contas, em ordem de criação, inclusive as sem movimento (com `changeCents` igual a `0`):
  - `balanceCents` é o saldo **atual**;
  - `changeCents` é a variação do saldo no mês: receitas menos despesas, mais transferências recebidas, menos transferências enviadas.
- Transferências não entram em receitas nem em despesas ([ADR 0007](../decisions/0007-transferencias-entre-locais.md)).

## `GET /api/v1/summary/balance-history?year=YYYY&timeZone=…`

`year` (a partir de 1970) e `timeZone` (nome IANA, como `America/Sao_Paulo`) são obrigatórios. Sem eles, ou com valores inválidos, a rota responde `400`.

```json
{
  "year": 2026,
  "points": [
    { "month": "2026-01", "balanceCents": 120000, "availableCents": 120000, "reserveCents": 0, "investedCents": 0, "receivableCents": 0 },
    { "month": "2026-12", "balanceCents": 848100, "availableCents": 548100, "reserveCents": 300000, "investedCents": 0, "receivableCents": 0 }
  ]
}
```

- Há um ponto por mês, de janeiro até o mês corrente no fuso informado (até dezembro, para anos passados). Para anos futuros, `points` vem vazio.
- `balanceCents` é a soma dos saldos de todas as contas no fim do mês. No mês corrente, é o saldo de agora.
- `availableCents`, `reserveCents`, `investedCents` e `receivableCents` somam `balanceCents`, com as marcas de hoje das contas ([ADR 0037](../decisions/0037-saldo-disponivel-reserva-e-investido.md)). `receivableCents` é o emprestado que ainda não voltou ([ADR 0041](../decisions/0041-emprestimos-a-outras-pessoas.md)).
- O cálculo parte do saldo atual, desconta o que as movimentações mudaram depois de cada mês e tira o saldo inicial das contas abertas depois dele ([ADR 0014](../decisions/0014-saldo-inicial-e-data-de-abertura.md)). As duas linhas de uma transferência se anulam, então ela não muda o total.
- Uma conta aberta em 15 de junho com R$ 1.000 entra com esses R$ 1.000 a partir de junho. Lançamentos dela com data anterior à abertura contam na própria data.

## `GET /api/v1/summary/account-balance-history?year=YYYY&timeZone=…`

O saldo de cada conta no fim de cada mês do ano, com o que entrou e saiu dela no mês. Alimenta a tela de Contas. O motivo e as alternativas estão na [ADR 0021](../decisions/0021-saldo-por-conta-e-lista-unificada.md). Os parâmetros e os erros são os mesmos de `balance-history`.

```json
{
  "year": 2026,
  "accounts": [
    {
      "accountId": "…", "label": "Conta principal", "type": "BANK", "institutionName": "Banco Aurora",
      "openedOn": "2026-10-01",
      "points": [
        { "month": "2026-12", "balanceCents": 774220, "revenueCents": 480000, "expenseCents": 211300,
          "transfersInCents": 0, "transfersOutCents": 15000 }
      ]
    }
  ]
}
```

- As contas vêm na ordem de cadastro, cada uma com um ponto por mês, como em `balance-history`. Para anos futuros, `accounts` vem vazio.
- `balanceCents` é o saldo no fim do mês; no mês corrente, o saldo de agora. `revenueCents`, `expenseCents`, `transfersInCents` e `transfersOutCents` são do próprio mês, todos positivos.
- Meses que terminam antes de `openedOn` não contam o saldo inicial, então, em cada mês, a soma das contas é o ponto do mesmo mês em `balance-history`. Sem lançamentos antes da abertura, esses meses têm saldo zero.

## Código

- Controller: `backend/src/main/java/api/financas/controllers/SummaryController.java`
- Serviço: `backend/src/main/java/api/financas/services/SummaryService.java`
- Consultas: `MovementRepository` (receitas, despesas e categorias) e `LedgerEntryRepository` (variação por conta, saldo por mês e somas por conta e mês), em `backend/src/main/java/api/financas/persistence/`
- Índices: `idx_movements_owner_occurred_at` e `idx_ledger_entries_account_occurred_at`, em `backend/src/main/resources/db/migration/V7__ledger.sql`
