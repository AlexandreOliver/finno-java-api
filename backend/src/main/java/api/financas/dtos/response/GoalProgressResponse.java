package api.financas.dtos.response;

import api.financas.enums.GoalPeriod;
import api.financas.enums.GoalStatus;
import api.financas.enums.TransactionType;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Progresso de uma meta no período que contém o mês pedido (ADR 0027): o mês, numa meta mensal; o
 * ano, numa anual.
 *
 * @param periodStart    primeiro dia do período
 * @param periodEnd      último dia do período
 * @param realizedCents  receitas ou despesas lançadas no período, cada parcela no mês dela
 * @param pendingCents   planejados pendentes com data no período (atrasados inclusive)
 * @param status         situação: veja {@link GoalStatus}
 */
public record GoalProgressResponse(
    UUID goalId,
    TransactionType type,
    UUID categoryId,
    String categoryLabel,
    GoalPeriod period,
    int amountCents,
    LocalDate periodStart,
    LocalDate periodEnd,
    long realizedCents,
    long pendingCents,
    GoalStatus status
) { }
