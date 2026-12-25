package api.financas.dtos.response;

import api.financas.enums.GoalPeriod;
import api.financas.enums.TransactionType;

import java.time.YearMonth;
import java.util.UUID;

/**
 * Uma meta (ADR 0027). {@code categoryId} e {@code categoryLabel} são nulos na meta do total.
 *
 * @param startsOn primeiro mês em que vale (numa anual, janeiro do primeiro ano)
 * @param endsOn   último mês em que vale (numa anual, janeiro do último ano); nulo quando não tem fim
 */
public record GoalResponse(
    UUID id,
    TransactionType type,
    UUID categoryId,
    String categoryLabel,
    GoalPeriod period,
    int amountCents,
    YearMonth startsOn,
    YearMonth endsOn
) { }
